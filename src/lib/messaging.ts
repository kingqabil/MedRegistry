export type DeliveryStatus = "sent" | "skipped" | "failed";

export interface DeliveryResult {
  channel: "email" | "sms";
  provider: "resend" | "twilio";
  status: DeliveryStatus;
  recipients: number;
  detail?: string;
}

const DEFAULT_TIMEOUT_MS = 10_000;

async function postWithTimeout(url: string, init: RequestInit) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
}

/**
 * Email delivery via Resend HTTP API. When RESEND_API_KEY is not configured the
 * message is skipped gracefully — in-app dashboard notifications are still
 * created, so the expiry alerting workflow never depends on an external vendor.
 */
export async function sendEmail(input: {
  to: string[];
  subject: string;
  html: string;
}): Promise<DeliveryResult> {
  const recipients = [...new Set(input.to.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (recipients.length === 0) {
    return { channel: "email", provider: "resend", status: "skipped", recipients: 0, detail: "No recipients" };
  }
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      channel: "email",
      provider: "resend",
      status: "skipped",
      recipients: recipients.length,
      detail: "RESEND_API_KEY not configured",
    };
  }
  const from = process.env.MAIL_FROM?.trim() || "MedRegistry <alerts@medreg.health>";
  try {
    const response = await postWithTimeout("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: recipients, subject: input.subject, html: input.html }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return {
        channel: "email",
        provider: "resend",
        status: "failed",
        recipients: recipients.length,
        detail: `Resend responded ${response.status}${text ? `: ${text.slice(0, 160)}` : ""}`,
      };
    }
    return { channel: "email", provider: "resend", status: "sent", recipients: recipients.length };
  } catch (error) {
    return {
      channel: "email",
      provider: "resend",
      status: "failed",
      recipients: recipients.length,
      detail: error instanceof Error ? error.message : "Email delivery failed",
    };
  }
}

/** SMS delivery via Twilio REST API. Skipped gracefully when not configured. */
export async function sendSms(input: { to: string[]; body: string }): Promise<DeliveryResult> {
  const recipients = [...new Set(input.to.map((p) => p.trim()).filter(Boolean))];
  if (recipients.length === 0) {
    return { channel: "sms", provider: "twilio", status: "skipped", recipients: 0, detail: "No recipients" };
  }
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !token || !from) {
    return {
      channel: "sms",
      provider: "twilio",
      status: "skipped",
      recipients: recipients.length,
      detail: "Twilio credentials not configured",
    };
  }
  let sent = 0;
  let failedDetail = "";
  for (const to of recipients) {
    try {
      const body = new URLSearchParams({ To: to, From: from, Body: input.body.slice(0, 1500) });
      const response = await postWithTimeout(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
        },
      );
      if (response.ok) sent += 1;
      else failedDetail = `Twilio responded ${response.status}`;
    } catch (error) {
      failedDetail = error instanceof Error ? error.message : "SMS delivery failed";
    }
  }
  if (sent === recipients.length) {
    return { channel: "sms", provider: "twilio", status: "sent", recipients: sent };
  }
  if (sent > 0) {
    return {
      channel: "sms",
      provider: "twilio",
      status: "failed",
      recipients: sent,
      detail: `Delivered ${sent}/${recipients.length}. ${failedDetail}`,
    };
  }
  return {
    channel: "sms",
    provider: "twilio",
    status: "failed",
    recipients: 0,
    detail: failedDetail || "SMS delivery failed",
  };
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

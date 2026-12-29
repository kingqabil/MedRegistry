"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client";

interface ScanResult {
  expiringSoonDoctors: number;
  expiringSoonClinics: number;
  markedExpiredDoctors: number;
  markedExpiredClinics: number;
  alertsCreated: number;
  notificationsCreated: number;
}

/** Admin-triggered licence expiry scan (also runs via the cron endpoint). */
export function ExpiryScanButton({ variant = "secondary" }: { variant?: "default" | "secondary" | "outline" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const { result } = await apiRequest<{ result: ScanResult }>("/api/admin/expiry-scan", { method: "POST" });
      const changed = result.alertsCreated + result.markedExpiredDoctors + result.markedExpiredClinics;
      toast.success(
        changed > 0
          ? `Scan complete — ${result.alertsCreated} new alert${result.alertsCreated === 1 ? "" : "s"}, ${result.markedExpiredDoctors + result.markedExpiredClinics} record${result.markedExpiredDoctors + result.markedExpiredClinics === 1 ? "" : "s"} marked expired`
          : `Scan complete — ${result.expiringSoonDoctors} doctor${result.expiringSoonDoctors === 1 ? "" : "s"} and ${result.expiringSoonClinics} clinic${result.expiringSoonClinics === 1 ? "" : "s"} expiring within 30 days, no new alerts`,
      );
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Expiry scan failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button type="button" variant={variant} onClick={run} disabled={pending}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
      {pending ? "Scanning licences…" : "Run expiry scan"}
    </Button>
  );
}

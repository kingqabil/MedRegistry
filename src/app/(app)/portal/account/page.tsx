import { KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { ChangePasswordForm } from "@/components/workspace/change-password-form";
import { DetailRow, Panel } from "@/components/workspace/ui";
import { requirePageUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security — Doctor portal" };

export default async function PortalAccountPage() {
  const user = await requirePageUser(["DOCTOR"]);

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title="Account & security"
        description="Manage the credentials you use to sign in to the doctor portal."
        back={{ href: "/portal", label: "Back to overview" }}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-brand-600" aria-hidden /> Change password
            </span>
          }
          description="Choose a strong password you do not use anywhere else."
        >
          <div className="max-w-xl">
            <ChangePasswordForm />
          </div>
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <UserRound className="h-5 w-5 text-brand-600" aria-hidden /> Sign-in details
            </span>
          }
        >
          <dl className="divide-y divide-sand-200">
            <DetailRow label="Name">{user.name}</DetailRow>
            <DetailRow label="Email">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden /> {user.email}
              </span>
            </DetailRow>
            <DetailRow label="Account type">{ROLE_LABELS[user.role]}</DetailRow>
          </dl>
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            Sessions expire automatically after 8 hours. Changing your password signs out every other device immediately.
          </p>
        </Panel>
      </div>
    </>
  );
}

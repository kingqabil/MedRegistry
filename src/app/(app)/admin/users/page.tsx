import { KeyRound, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { UserManager, type UserRow } from "@/components/workspace/user-manager";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminUserSelect, sortAdminUsers, toAdminUserRow } from "@/lib/queries/users";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users & access — Registry administration" };

export default async function AdminUsersPage() {
  const current = await requirePageUser(["SUPER_ADMIN"]);
  const records = await prisma.user.findMany({
    select: adminUserSelect,
    orderBy: { name: "asc" },
  });
  const users: UserRow[] = sortAdminUsers(records.map(toAdminUserRow));

  const total = users.length;
  const active = users.filter((u) => u.isActive).length;
  const admins = users.filter((u) => u.role === "SUPER_ADMIN" && u.isActive).length;
  const inactive = total - active;

  const stats = [
    { label: "Total accounts", value: total, icon: Users, tone: "bg-brand-50 text-brand-700" },
    { label: "Active accounts", value: active, icon: UserCheck, tone: "bg-sky-50 text-sky-700" },
    { label: "Active super admins", value: admins, icon: ShieldCheck, tone: "bg-amber-50 text-amber-700" },
    { label: "Deactivated", value: inactive, icon: UserX, tone: "bg-sand-100 text-slate-600" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Access control"
        title="Users & access"
        description="View every account's login details and role, update staff profiles and permissions, deactivate access, or set a new password for any user — including other administrators."
        actions={
          <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-sand-300 bg-white px-3.5 text-xs font-semibold text-slate-600">
            <Users className="h-4 w-4 text-brand-600" aria-hidden /> {active} active · {total} total
          </span>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.tone}`}>
              <item.icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="font-display text-3xl leading-none text-brand-950">{item.value}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 px-4 py-3.5 text-sm leading-relaxed text-brand-900">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
        <p>
          <span className="font-semibold">Passwords cannot be viewed.</span> Every password is stored as a one-way
          bcrypt hash, so not even a super admin can read an existing password. Use{" "}
          <span className="font-semibold">Reset password</span> on any account to set a new one — the user is signed out
          of all sessions immediately and can sign in with the new password.
        </p>
      </div>

      <UserManager users={users} currentUserId={current.id} />
    </>
  );
}

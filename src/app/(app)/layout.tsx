import { requirePageUser } from "@/lib/auth";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export const dynamic = "force-dynamic";

/** Authenticated workspace layout shared by /portal, /officer and /admin. */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return (
    <WorkspaceShell user={{ id: user.id, name: user.name, email: user.email, role: user.role }}>{children}</WorkspaceShell>
  );
}

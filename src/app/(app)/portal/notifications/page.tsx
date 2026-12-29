import { PageHeader } from "@/components/workspace/workspace-shell";
import { NotificationList } from "@/components/workspace/notification-list";
import { requirePageUser } from "@/lib/auth";
import { getDoctorNotifications } from "@/lib/queries/portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alerts & notices — Doctor portal" };

export default async function PortalNotificationsPage() {
  const user = await requirePageUser(["DOCTOR"]);
  const { notifications, unreadCount } = await getDoctorNotifications(user.id, 100);

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title="Alerts & notices"
        description="Licence renewal reminders and review decisions sent to you by the Regional Health Authority."
        back={{ href: "/portal", label: "Back to overview" }}
      />
      <div className="max-w-3xl">
        <NotificationList
          notifications={notifications.map((n) => ({
            ...n,
            createdAt: n.createdAt.toISOString(),
            readAt: n.readAt ? n.readAt.toISOString() : null,
          }))}
          unreadCount={unreadCount}
        />
      </div>
    </>
  );
}

import { PageHeader } from "@/components/workspace/workspace-shell";
import { NotificationList } from "@/components/workspace/notification-list";
import { requirePageUser } from "@/lib/auth";
import { getAdminNotifications } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alerts & notices — Registry administration" };

export default async function AdminNotificationsPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const { notifications, unreadCount } = await getAdminNotifications(120);

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Notifications"
        title="Alerts & notices"
        description="Licence expiry warnings, new submissions and system notices for the registry team. Opening the linked record does not mark an alert as read — use the controls below."
      />
      <div className="max-w-3xl">
        <NotificationList
          notifications={notifications.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            message: n.message,
            severity: n.severity,
            actionUrl: n.actionUrl,
            readAt: n.readAt ? n.readAt.toISOString() : null,
            createdAt: n.createdAt.toISOString(),
          }))}
          unreadCount={unreadCount}
        />
      </div>
    </>
  );
}

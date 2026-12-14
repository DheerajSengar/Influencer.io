"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, LifeBuoy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth, UserRole } from "@/context/AuthContext";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

interface SupportTicketItem {
  id: string;
  subject: string;
  message: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  createdAt: string;
  user: { id: string; name: string; email: string; role: string };
}

interface NotificationsAndSupportProps {
  role: UserRole;
  navItems: Array<{ label: string; href: string; badge?: string }>;
}

export function NotificationsAndSupport({ role, navItems }: NotificationsAndSupportProps) {
  const { user, apiRequest } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [notifRes, ticketRes] = await Promise.all([
        apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>("/api/support/notifications"),
        apiRequest<{ tickets: SupportTicketItem[] }>("/api/support/tickets"),
      ]);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
      setTickets(ticketRes.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notifications & tickets");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleMarkAllRead = async () => {
    await apiRequest("/api/support/notifications/read-all", { method: "POST" });
    await loadAll();
  };

  const handleMarkRead = async (id: string) => {
    await apiRequest(`/api/support/notifications/${id}/read`, { method: "PATCH" });
    await loadAll();
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/support/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, message }),
      });
      setSubject("");
      setMessage("");
      setNotice("Support ticket submitted.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit ticket");
    }
  };

  const handleTicketStatus = async (
    ticketId: string,
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"
  ) => {
    await apiRequest(`/api/support/tickets/${ticketId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  return (
    <AppShell
      role={role}
      title="Notifications & Support"
      subtitle="View platform alerts and submit or manage support tickets."
      navItems={navItems}
    >
      {notice && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-indigo-400" />
              Notifications ({unreadCount} unread)
            </h2>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-slate-400">No notifications yet.</p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-4 ${
                    n.isRead
                      ? "border-slate-800 bg-slate-950/40"
                      : "border-indigo-500/40 bg-indigo-500/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{n.title}</h3>
                    {!n.isRead && (
                      <button
                        onClick={() => handleMarkRead(n.id)}
                        className="text-[11px] text-indigo-300 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-emerald-400" />
              New Support Ticket
            </h2>
            <form onSubmit={handleCreateTicket} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Subject *"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <textarea
                rows={3}
                required
                placeholder="Describe your issue or question..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition"
              >
                Submit Ticket
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Support Tickets ({tickets.length})</h2>
            {tickets.length === 0 ? (
              <p className="text-sm text-slate-400">No support tickets yet.</p>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{t.subject}</h3>
                      <span className="px-2 py-0.5 rounded-full border border-slate-700 text-[10px] font-semibold text-slate-200">
                        {t.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{t.message}</p>
                    {role === "ADMIN" && (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                        <span className="text-slate-400">
                          From: {t.user.name} ({t.user.role})
                        </span>
                        <select
                          value={t.status}
                          onChange={(e) =>
                            handleTicketStatus(
                              t.id,
                              e.target.value as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"
                            )
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

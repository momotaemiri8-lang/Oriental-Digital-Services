import { useEffect, useRef, useState } from 'react';
import type { NotificationItem } from '../../types';
import { apiRequest } from '../../services/apiClient';
import { requestNotificationPermission } from '../../utils/device';

const POLL_MS = 60_000;

/**
 * While permission is granted, checks for new unread portal notifications once a minute.
 * The first check only records what already exists, so returning users are not alerted
 * about old items. Alerts fire only while the tab is hidden.
 */
export function useBrowserAlerts(enabled: boolean): void {
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!enabled || typeof Notification === 'undefined') return;
    const poll = async () => {
      if (Notification.permission !== 'granted') return;
      try {
        const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
        if (seen.current === null) {
          seen.current = new Set(res.notifications.map((n) => n.id));
          return;
        }
        const fresh = res.notifications.filter((n) => !n.read && !seen.current!.has(n.id));
        res.notifications.forEach((n) => seen.current!.add(n.id));
        if (fresh.length > 0 && document.visibilityState === 'hidden') {
          const first = fresh[0];
          const more = fresh.length > 1 ? ` (+${fresh.length - 1} more)` : '';
          new Notification(`${first.title}${more}`, { body: first.message, tag: 'ods-notifications' });
        }
      } catch {
        // signed out or offline: stay quiet
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);
}

/** Opt-in control. Permission is requested only from this tap, never on page load. */
export function NotificationOptIn() {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  if (permission === 'unsupported') return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#121212] px-4 py-3">
      <p className="text-xs leading-relaxed text-[#A3A3A3]">
        Get a browser alert when a new portal notification arrives while this tab is in the background.
      </p>
      {permission === 'granted' ? (
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#D4AF37]">Alerts on</span>
      ) : permission === 'denied' ? (
        <span className="text-xs text-[#A3A3A3]">Blocked in browser settings</span>
      ) : (
        <button
          type="button"
          onClick={async () => setPermission(await requestNotificationPermission())}
          className="min-h-[44px] border border-[#D4AF37] px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-white hover:bg-[#D4AF37]/10"
        >
          Enable alerts
        </button>
      )}
    </div>
  );
}

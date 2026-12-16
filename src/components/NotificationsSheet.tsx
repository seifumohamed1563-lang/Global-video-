import { Bell, CheckCheck, ExternalLink, Trash2, X } from 'lucide-react';
import { formatRelativeTime, sanitizeExternalUrl } from '../data/options';
import type { BrowserPushStatus } from '../services/pushNotifications';
import type { AppNotification, NavTab } from '../types';

interface NotificationsSheetProps {
  open: boolean;
  notifications: AppNotification[];
  pushStatus: BrowserPushStatus;
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onEnablePush: () => void;
  onSelectNotification: (notif: AppNotification) => void;
}

export function NotificationsSheet({
  open,
  notifications,
  pushStatus,
  onClose,
  onMarkAllRead,
  onClearAll,
  onEnablePush,
  onSelectNotification,
}: NotificationsSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-white dark:bg-[#131720] border border-stone-200 dark:border-white/15 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden text-stone-950 dark:text-stone-100"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h2 className="font-display text-lg font-bold tracking-tight">
              Live Alerts
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {notifications.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  aria-label="Mark all read"
                  className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/5 inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Read all</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  aria-label="Clear notifications"
                  className="min-h-[40px] min-w-[40px] rounded-lg text-stone-500 hover:text-red-600 hover:bg-stone-100 dark:hover:bg-white/5 inline-flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-full flex items-center justify-center text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Browser push prompt */}
        {pushStatus !== 'granted' && pushStatus !== 'unsupported' && (
          <div className="px-5 py-3 bg-stone-50 dark:bg-white/5 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
            <p className="text-xs text-stone-600 dark:text-stone-300">
              {pushStatus === 'denied'
                ? 'Browser notifications are blocked in site settings.'
                : 'Enable Android / desktop alerts for live goals & breaking dispatches.'}
            </p>
            {pushStatus !== 'denied' && (
              <button
                type="button"
                onClick={onEnablePush}
                className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Enable
              </button>
            )}
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-white/8">
          {notifications.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <p className="font-display text-base font-bold text-stone-900 dark:text-white">
                No alerts yet
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                New breaking news and live goal updates from followed matches will
                appear here automatically.
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              const safeLink = sanitizeExternalUrl(n.linkUrl);
              return (
                <div
                  key={n.id}
                  onClick={() => onSelectNotification(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onSelectNotification(n);
                    }
                  }}
                  className={`px-5 py-3.5 cursor-pointer transition-colors hover:bg-stone-50 dark:hover:bg-white/5 flex items-start justify-between gap-3 ${
                    !n.read ? 'bg-red-50/50 dark:bg-red-500/5' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        {n.kind === 'goal'
                          ? 'Goal Alert'
                          : n.kind === 'match_live'
                          ? 'Kickoff'
                          : n.kind === 'full_time'
                          ? 'Full Time'
                          : 'Breaking'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                        {formatRelativeTime(n.timestamp)}
                      </span>
                      {!n.read && (
                        <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-stone-900 dark:text-white leading-snug">
                      {n.title}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {n.body}
                    </p>
                  </div>

                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label="Open source article"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-red-600 shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-stone-200 dark:border-white/10 flex justify-between items-center text-xs text-stone-500 dark:text-stone-400">
          <span>Tap any alert to jump straight to the story or scoreboard</span>
          <button
            type="button"
            onClick={() => {
              onSelectNotification({
                id: 'nav',
                kind: 'system',
                title: '',
                body: '',
                timestamp: new Date().toISOString(),
                read: true,
                targetTab: 'profile' as NavTab,
              });
            }}
            className="font-semibold text-red-600 dark:text-red-400 hover:underline"
          >
            Alert settings
          </button>
        </div>
      </div>
    </div>
  );
}

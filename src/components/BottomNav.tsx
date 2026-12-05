import { Compass, Home, MessageSquare, Plus, Radio, User } from 'lucide-react';
import type { BottomNavTab } from '../types';

interface BottomNavProps {
  activeTab: BottomNavTab;
  onSelectTab: (tab: BottomNavTab) => void;
  unreadInboxCount: number;
  liveCount?: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  unreadInboxCount,
  liveCount = 0,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-black/75 backdrop-blur-xl border-t border-white/12 shadow-[0_-8px_32px_rgba(0,0,0,0.5)] grid grid-cols-6 items-center px-1 pb-[env(safe-area-inset-bottom)]"
    >
      <NavButton
        label="Home"
        active={activeTab === 'home'}
        onClick={() => onSelectTab('home')}
        icon={<Home className="w-[20px] h-[20px]" strokeWidth={activeTab === 'home' ? 2.4 : 1.8} />}
      />

      <NavButton
        label="Discover"
        active={activeTab === 'discover'}
        onClick={() => onSelectTab('discover')}
        icon={<Compass className="w-[20px] h-[20px]" strokeWidth={activeTab === 'discover' ? 2.4 : 1.8} />}
      />

      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={() => onSelectTab('upload')}
          aria-label="Upload video"
          className={`min-h-[44px] min-w-[48px] flex items-center justify-center transition-transform duration-150 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-xl ${
            activeTab === 'upload' ? 'scale-105' : ''
          }`}
        >
          <span className="relative inline-flex items-center justify-center w-10 h-7">
            <span
              aria-hidden="true"
              className="absolute -left-[3px] inset-y-0 w-8 rounded-[9px] bg-[#00F2EA]"
            />
            <span
              aria-hidden="true"
              className="absolute -right-[3px] inset-y-0 w-8 rounded-[9px] bg-[#FF0050]"
            />
            <span className="relative z-10 w-9 h-7 rounded-[8px] bg-white text-black flex items-center justify-center shadow-sm">
              <Plus className="w-5 h-5 stroke-[2.8]" />
            </span>
          </span>
        </button>
      </div>

      <NavButton
        label="LIVE"
        active={activeTab === 'live'}
        onClick={() => onSelectTab('live')}
        badgeCount={liveCount > 0 ? liveCount : undefined}
        icon={
          <Radio
            className={`w-[20px] h-[20px] ${
              activeTab === 'live' ? 'text-[#FF0050]' : 'text-[#FF2E54]'
            }`}
            strokeWidth={activeTab === 'live' ? 2.5 : 2}
          />
        }
      />

      <NavButton
        label="Inbox"
        active={activeTab === 'inbox'}
        onClick={() => onSelectTab('inbox')}
        badgeCount={unreadInboxCount}
        icon={<MessageSquare className="w-[20px] h-[20px]" strokeWidth={activeTab === 'inbox' ? 2.4 : 1.8} />}
      />

      <NavButton
        label="Profile"
        active={activeTab === 'profile'}
        onClick={() => onSelectTab('profile')}
        icon={<User className="w-[20px] h-[20px]" strokeWidth={activeTab === 'profile' ? 2.4 : 1.8} />}
      />
    </nav>
  );
}

interface NavButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  badgeCount?: number;
}

function NavButton({ label, active, onClick, icon, badgeCount }: NavButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E54] rounded-lg ${
        active ? 'text-white' : 'text-white/55 hover:text-white/85'
      }`}
    >
      <span className="relative">
        {icon}
        {typeof badgeCount === 'number' && badgeCount > 0 && (
          <span
            aria-label={`${badgeCount} unread notifications`}
            className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF0050] text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none shadow-[0_0_10px_rgba(255,0,80,0.65)] ring-2 ring-black"
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </span>
      <span className="text-[10.5px] font-medium tracking-tight leading-none whitespace-nowrap">
        {label}
      </span>
    </button>
  );
}

import { useState } from 'react';
import { Check } from 'lucide-react';

interface CreatorAvatarProps {
  name: string;
  handle: string;
  avatarUrl?: string;
  color: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  verified?: boolean;
  glow?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CreatorAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function CreatorAvatar({
  name,
  handle,
  avatarUrl,
  color,
  size = 'md',
  verified = false,
  glow = false,
  className = '',
}: CreatorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || handle.replace('@', '').slice(0, 2).toUpperCase();

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden flex items-center justify-center font-display font-semibold text-white select-none ${
          glow
            ? 'ring-2 ring-white/95 shadow-[0_0_18px_rgba(0,242,234,0.4),0_0_10px_rgba(255,0,80,0.28)]'
            : 'ring-1 ring-white/25'
        }`}
        style={{ backgroundColor: color }}
      >
        {avatarUrl && !imgFailed ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      {verified && size !== 'sm' && (
        <span
          aria-label="Verified creator"
          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center ring-2 ring-black"
        >
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </span>
      )}
    </div>
  );
}

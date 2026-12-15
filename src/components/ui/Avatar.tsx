import { useState } from 'react';
import { PRESET_AVATARS } from '../../lib/constants';

interface AvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function Avatar({ src, name = 'Player', size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolved = src && !failed ? src : PRESET_AVATARS[0].url;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'QM';

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-2xl overflow-hidden border-2 border-[var(--qm-border)] bg-[var(--qm-surface-alt)] flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {!failed && resolved ? (
        <img
          src={resolved}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="font-display font-bold text-[var(--qm-text)]">{initials}</span>
      )}
    </div>
  );
}

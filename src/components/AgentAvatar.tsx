import { useState } from 'react';

interface AgentAvatarProps {
  name: string;
  photo: string | null;
  size?: 'sm' | 'md' | 'lg' | 'tv';
}

export function AgentAvatar({ name, photo, size = 'lg' }: AgentAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const initial = (name.trim().charAt(0) || '?').toUpperCase();

  const sizeClasses = {
    sm: 'w-9 h-9 text-sm',
    md: 'w-12 h-12 text-lg',
    lg: 'w-20 h-20 text-2xl',
    tv: 'w-24 h-24 text-3xl',
  }[size];

  const showImage = Boolean(photo) && !imgError;

  return (
    <div
      className={`relative shrink-0 rounded-full p-[2px] bg-gradient-to-tr from-blue-600 via-cyan-400 to-sky-300 shadow-[0_0_22px_rgba(34,211,238,0.32)] ${sizeClasses}`}
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-[#0e1526] flex items-center justify-center">
        {showImage ? (
          <img
            src={photo!}
            alt={`${name} profile`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span
            aria-label={`${name} avatar initial ${initial}`}
            className="font-display font-extrabold tracking-tight text-cyan-200 select-none flex items-center justify-center w-full h-full bg-radial from-cyan-500/20 via-[#111b33] to-[#0b101d]"
          >
            {initial}
          </span>
        )}
      </div>
    </div>
  );
}

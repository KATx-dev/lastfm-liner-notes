import { useState } from 'react';
import { Disc } from 'lucide-react';

export interface ArtworkTileProps {
  src?: string;
  alt: string;
  label: string;
  size?: number;
  rounded?: 'sm' | 'full';
}

function getInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'LN';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function ArtworkTile({
  src,
  alt,
  label,
  size = 56,
  rounded = 'sm',
}: ArtworkTileProps) {
  const [failed, setFailed] = useState(false);
  const borderRadius = rounded === 'full' ? '50%' : '10px';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius,
          objectFit: 'cover',
          flexShrink: 0,
          border: '1px solid var(--border-subtle)',
          background: '#0d1019',
        }}
      />
    );
  }

  return (
    <div
      aria-label={alt}
      style={{
        width: size,
        height: size,
        borderRadius,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        background:
          'linear-gradient(135deg, rgba(59, 91, 255, 0.32), rgba(18, 22, 34, 0.95))',
        border: '1px solid var(--border-strong)',
        color: 'var(--ink-primary)',
        fontFamily: 'var(--font-display)',
        fontWeight: 700,
        fontSize: Math.max(12, Math.round(size * 0.28)),
      }}
    >
      {size >= 96 ? <Disc size={18} aria-hidden="true" style={{ opacity: 0.75 }} /> : null}
      <span>{getInitials(label)}</span>
    </div>
  );
}

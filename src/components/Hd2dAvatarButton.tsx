import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

interface Hd2dAvatarButtonProps {
  accentHex?: string;
  active?: boolean;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
  title?: string;
  disabled?: boolean;
}

const PIXEL_SPARK_DIRS = [
  { x: '-26px', y: '-22px' },
  { x: '26px', y: '-20px' },
  { x: '-22px', y: '24px' },
  { x: '24px', y: '22px' },
  { x: '0px', y: '-30px' },
  { x: '0px', y: '28px' },
] as const;

let rippleSeq = 1;

/**
 * Interactive HD-2D pixel avatar button with job-accented atmospheric bloom halo,
 * pixel-crisp corner glints, and pointer-origin expanding wave ripples + pixel sparks on click.
 */
export function Hd2dAvatarButton({
  accentHex = '#e0b354',
  active = false,
  onClick,
  className = '',
  contentClassName = 'w-full h-full',
  children,
  title,
  disabled = false,
}: Hd2dAvatarButtonProps) {
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const [popKey, setPopKey] = useState(0);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = ++rippleSeq;

    setRipples((prev) => [...prev.slice(-3), { id, x, y }]);
    setPopKey((k) => k + 1);

    setTimeout(() => {
      setRipples((prev) => prev.filter((item) => item.id !== id));
    }, 760);

    onClick?.(e);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={handleClick}
      style={
        active
          ? {
              boxShadow: `0 0 26px ${accentHex}38, inset 0 0 18px ${accentHex}1c`,
              borderColor: accentHex,
            }
          : undefined
      }
      className={`group hd2d-avatar-surface ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      {/* Backlit HD-2D Atmospheric Pixel Bloom Glow */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
          active
            ? 'opacity-100 animate-hd2d-halo'
            : disabled
            ? 'opacity-0'
            : 'opacity-0 group-hover:opacity-80'
        }`}
        style={{
          background: `radial-gradient(circle at 38% 42%, ${accentHex}36 0%, ${accentHex}10 46%, transparent 74%)`,
        }}
      />

      {/* Crisp 4px HD-2D Pixel Corner Glints on Hover / Active */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1.5 left-1.5 w-1.5 h-1.5 transition-opacity duration-200 ${
          active ? 'opacity-100' : disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-90'
        }`}
        style={{ backgroundColor: accentHex, boxShadow: `0 0 8px ${accentHex}` }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1.5 right-1.5 w-1.5 h-1.5 transition-opacity duration-200 ${
          active ? 'opacity-100' : disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-90'
        }`}
        style={{ backgroundColor: accentHex, boxShadow: `0 0 8px ${accentHex}` }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1.5 left-1.5 w-1.5 h-1.5 transition-opacity duration-200 ${
          active ? 'opacity-70' : disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-65'
        }`}
        style={{ backgroundColor: accentHex }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1.5 right-1.5 w-1.5 h-1.5 transition-opacity duration-200 ${
          active ? 'opacity-70' : disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-65'
        }`}
        style={{ backgroundColor: accentHex }}
      />

      {/* Click Wave Ripple Rings & Diagonal Pixel Sparks */}
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        >
          {/* Primary expanding wave */}
          <span
            className="absolute w-16 h-16 rounded-full border-2 animate-hd2d-ripple"
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              borderColor: accentHex,
              background: `radial-gradient(circle, ${accentHex}42 0%, transparent 68%)`,
              boxShadow: `0 0 18px ${accentHex}`,
            }}
          />
          {/* Secondary golden diffraction echo */}
          <span
            className="absolute w-14 h-14 rounded-full border animate-hd2d-ripple-echo"
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              borderColor: '#fef08a',
            }}
          />
          {/* Pixelated square spark motes */}
          {PIXEL_SPARK_DIRS.map((dir, sIdx) => (
            <span
              key={sIdx}
              className="absolute w-1.5 h-1.5 animate-hd2d-spark"
              style={
                {
                  left: `${r.x}px`,
                  top: `${r.y}px`,
                  backgroundColor: sIdx % 2 === 0 ? '#fef08a' : accentHex,
                  boxShadow: `0 0 6px ${accentHex}`,
                  '--spark-x': dir.x,
                  '--spark-y': dir.y,
                } as CSSProperties
              }
            />
          ))}
        </span>
      ))}

      {/* Content wrapper with subtle pop reaction */}
      <div
        key={popKey > 0 ? `pop_${popKey}` : 'idle'}
        className={`relative z-10 ${contentClassName} ${
          popKey > 0 ? 'animate-hd2d-pop' : ''
        }`}
      >
        {children}
      </div>
    </button>
  );
}

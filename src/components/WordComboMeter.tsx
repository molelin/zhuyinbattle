import React, { useEffect, useState } from 'react';

interface WordComboMeterProps {
  combo: number;
  expiresAt: number;
  windowMs: number;
  paused?: boolean;
  hasTopHud?: boolean;
}

interface ComboTierStyle {
  label: string;
  sublabel: string;
  numberClass: string;
  barGradient: string;
  glowShadow: string;
  accentBorder: string;
}

function getTierStyle(combo: number): ComboTierStyle {
  if (combo >= 10) {
    return {
      label: '聖言連擊',
      sublabel: 'DIVINE CHAIN',
      numberClass:
        'bg-gradient-to-b from-white via-amber-200 to-fuchsia-300 bg-clip-text text-transparent drop-shadow-[0_0_16px_rgba(251,191,36,0.95)]',
      barGradient: 'linear-gradient(90deg, #38bdf8, #fde047, #f472b6)',
      glowShadow: '0 0 22px rgba(251, 191, 36, 0.55)',
      accentBorder: 'rgba(253, 224, 71, 0.85)',
    };
  }
  if (combo >= 7) {
    return {
      label: '爆燃狂潮',
      sublabel: 'OVERDRIVE',
      numberClass:
        'bg-gradient-to-b from-amber-100 via-orange-400 to-rose-500 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(249,115,22,0.92)]',
      barGradient: 'linear-gradient(90deg, #f97316, #ef4444, #fde047)',
      glowShadow: '0 0 18px rgba(239, 68, 68, 0.48)',
      accentBorder: 'rgba(251, 146, 60, 0.8)',
    };
  }
  if (combo >= 4) {
    return {
      label: '烈焰連擊',
      sublabel: 'BLAZING',
      numberClass:
        'bg-gradient-to-b from-yellow-100 via-amber-300 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(245,158,11,0.85)]',
      barGradient: 'linear-gradient(90deg, #f59e0b, #fde047)',
      glowShadow: '0 0 14px rgba(245, 158, 11, 0.4)',
      accentBorder: 'rgba(251, 191, 36, 0.72)',
    };
  }
  return {
    label: '連字連擊',
    sublabel: 'WORD CHAIN',
    numberClass:
      'bg-gradient-to-b from-white via-cyan-200 to-emerald-300 bg-clip-text text-transparent drop-shadow-[0_0_10px_rgba(56,189,248,0.8)]',
    barGradient: 'linear-gradient(90deg, #10b981, #38bdf8)',
    glowShadow: '0 0 12px rgba(56, 189, 248, 0.34)',
    accentBorder: 'rgba(56, 189, 248, 0.65)',
  };
}

export const WordComboMeter: React.FC<WordComboMeterProps> = ({
  combo,
  expiresAt,
  windowMs,
  paused = false,
  hasTopHud = false,
}) => {
  const [ratio, setRatio] = useState(1);

  useEffect(() => {
    if (combo < 2 || expiresAt <= 0 || paused) return;

    let rafId = 0;
    const tick = () => {
      const remaining = Math.max(0, expiresAt - Date.now());
      const nextRatio = Math.min(1, remaining / Math.max(1, windowMs));
      setRatio(nextRatio);
      if (remaining > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [combo, expiresAt, windowMs, paused]);

  if (combo < 2 || ratio <= 0) return null;

  const tier = getTierStyle(combo);

  return (
    <div
      aria-live="off"
      className={`pointer-events-none absolute right-2.5 sm:right-4 z-[34] select-none ${
        hasTopHud ? 'top-14 sm:top-[4.4rem]' : 'top-2.5 sm:top-3'
      }`}
    >
      <div
        className="relative flex flex-col items-end pr-2.5 pl-3 py-1"
        style={{
          borderRight: `3px solid ${tier.accentBorder}`,
          background:
            'linear-gradient(270deg, rgba(8, 12, 24, 0.74) 0%, rgba(8, 12, 24, 0.38) 72%, rgba(8, 12, 24, 0) 100%)',
        }}
      >
        <div className="flex items-baseline gap-1.5 leading-none">
          <div className="flex flex-col items-end leading-tight">
            <span className="text-[10px] font-black tracking-[0.18em] text-amber-100/95 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {tier.sublabel}
            </span>
            <span className="text-[11px] font-extrabold tracking-wider text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {tier.label}
            </span>
          </div>
          <span
            key={combo}
            className={`animate-aaa-combo-pop font-black italic tracking-tight text-2xl sm:text-3xl tabular-nums ${tier.numberClass}`}
          >
            {combo}
          </span>
        </div>

        {/* Sleek draining duration gauge */}
        <div
          className="mt-1.5 h-[3px] w-24 sm:w-28 overflow-hidden bg-slate-950/80 flex justify-end"
          style={{ boxShadow: tier.glowShadow }}
        >
          <div
            className="h-full origin-right will-change-transform"
            style={{
              width: `${Math.round(ratio * 1000) / 10}%`,
              background: tier.barGradient,
            }}
          />
        </div>
      </div>
    </div>
  );
};

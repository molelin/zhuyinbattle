import type { CSSProperties } from 'react';
import {
  CloudLightning,
  CloudRain,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import {
  TIME_OF_DAY_DEFS,
  WEATHER_DEFS,
  type StageAtmosphereState,
  type TimeOfDayId,
  type WeatherId,
} from '../shared/atmosphere.ts';

const RAIN_DROPS = [
  { left: '6%', delay: '0s', h: 24 },
  { left: '12%', delay: '0.28s', h: 32 },
  { left: '19%', delay: '0.52s', h: 22 },
  { left: '25%', delay: '0.14s', h: 28 },
  { left: '32%', delay: '0.67s', h: 26 },
  { left: '38%', delay: '0.35s', h: 34 },
  { left: '45%', delay: '0.09s', h: 24 },
  { left: '51%', delay: '0.46s', h: 30 },
  { left: '58%', delay: '0.21s', h: 26 },
  { left: '64%', delay: '0.73s', h: 28 },
  { left: '71%', delay: '0.39s', h: 22 },
  { left: '77%', delay: '0.16s', h: 32 },
  { left: '84%', delay: '0.58s', h: 25 },
  { left: '90%', delay: '0.05s', h: 30 },
  { left: '95%', delay: '0.42s', h: 24 },
];

const EMBER_FLAKES = [
  { left: '8%', delay: '0s', drift: '36px', size: 4 },
  { left: '16%', delay: '1.1s', drift: '-22px', size: 3 },
  { left: '24%', delay: '2.3s', drift: '44px', size: 5 },
  { left: '33%', delay: '0.6s', drift: '26px', size: 3 },
  { left: '42%', delay: '1.9s', drift: '-30px', size: 4 },
  { left: '51%', delay: '3.1s', drift: '38px', size: 4 },
  { left: '60%', delay: '0.9s', drift: '-18px', size: 3 },
  { left: '69%', delay: '2.6s', drift: '34px', size: 5 },
  { left: '78%', delay: '1.5s', drift: '20px', size: 3 },
  { left: '87%', delay: '0.3s', drift: '-26px', size: 4 },
  { left: '93%', delay: '2.9s', drift: '28px', size: 3 },
];

const STARFALL_STREAKS = [
  { left: '22%', top: '8%', delay: '0.2s', w: 72 },
  { left: '48%', top: '4%', delay: '1.7s', w: 92 },
  { left: '72%', top: '10%', delay: '3.1s', w: 80 },
  { left: '86%', top: '6%', delay: '0.9s', w: 68 },
  { left: '36%', top: '14%', delay: '2.4s', w: 64 },
];

const WIND_MOTES = [
  { left: '10%', top: '34%', delay: '0s', size: 4 },
  { left: '26%', top: '52%', delay: '1.3s', size: 3 },
  { left: '42%', top: '28%', delay: '2.6s', size: 4 },
  { left: '58%', top: '46%', delay: '0.8s', size: 3 },
  { left: '72%', top: '36%', delay: '3.4s', size: 4 },
  { left: '18%', top: '64%', delay: '4.1s', size: 3 },
];

const NIGHT_STARS = [
  { left: '8%', top: '11%', delay: '0s', size: 3 },
  { left: '17%', top: '19%', delay: '0.8s', size: 2 },
  { left: '27%', top: '9%', delay: '1.5s', size: 3 },
  { left: '39%', top: '16%', delay: '0.4s', size: 2 },
  { left: '52%', top: '8%', delay: '1.9s', size: 3 },
  { left: '63%', top: '18%', delay: '1.1s', size: 2 },
  { left: '74%', top: '10%', delay: '0.6s', size: 3 },
  { left: '83%', top: '21%', delay: '2.2s', size: 2 },
  { left: '92%', top: '12%', delay: '1.3s', size: 3 },
];

function TimeIcon({ timeOfDay, className }: { timeOfDay: TimeOfDayId; className?: string }) {
  switch (timeOfDay) {
    case 'dawn':
      return <Sunrise className={className} />;
    case 'day':
      return <Sun className={className} />;
    case 'dusk':
      return <Sunset className={className} />;
    case 'night':
      return <Moon className={className} />;
  }
}

function WeatherIcon({ weather, className }: { weather: WeatherId; className?: string }) {
  switch (weather) {
    case 'clear':
      return <Wind className={className} />;
    case 'rain':
      return <CloudRain className={className} />;
    case 'storm':
      return <CloudLightning className={className} />;
    case 'ember_ash':
      return <Flame className={className} />;
    case 'starfall':
      return <Sparkles className={className} />;
  }
}

const TIME_LIGHTING_OVERLAYS: Record<TimeOfDayId, string> = {
  dawn: 'linear-gradient(155deg, rgba(251, 146, 60, 0.24) 0%, rgba(254, 215, 170, 0.12) 34%, rgba(76, 29, 149, 0.14) 72%, rgba(15, 23, 42, 0.22) 100%)',
  day: 'linear-gradient(175deg, rgba(254, 249, 195, 0.16) 0%, rgba(253, 224, 71, 0.08) 38%, rgba(14, 165, 233, 0.05) 70%, transparent 100%)',
  dusk: 'linear-gradient(160deg, rgba(234, 88, 12, 0.28) 0%, rgba(190, 24, 93, 0.19) 42%, rgba(49, 46, 129, 0.28) 82%, rgba(15, 23, 42, 0.34) 100%)',
  night: 'linear-gradient(180deg, rgba(15, 23, 66, 0.56) 0%, rgba(30, 58, 138, 0.28) 46%, rgba(10, 14, 30, 0.44) 100%)',
};

const TIME_CELESTIAL_GLOW: Record<TimeOfDayId, { pos: string; color: string }> = {
  dawn: {
    pos: '18% 18%',
    color: 'radial-gradient(circle at 18% 18%, rgba(253, 186, 116, 0.42), rgba(251, 146, 60, 0.12) 36%, transparent 64%)',
  },
  day: {
    pos: '52% 10%',
    color: 'radial-gradient(circle at 52% 10%, rgba(254, 240, 138, 0.36), rgba(253, 224, 71, 0.1) 38%, transparent 66%)',
  },
  dusk: {
    pos: '82% 24%',
    color: 'radial-gradient(circle at 82% 24%, rgba(251, 113, 133, 0.36), rgba(234, 88, 12, 0.16) 36%, transparent 66%)',
  },
  night: {
    pos: '80% 16%',
    color: 'radial-gradient(circle at 80% 16%, rgba(186, 230, 253, 0.34), rgba(99, 102, 241, 0.14) 34%, transparent 62%)',
  },
};

export function StageAtmosphereOverlay({
  atmosphere,
  paused = false,
}: {
  atmosphere?: StageAtmosphereState;
  paused?: boolean;
}) {
  if (!atmosphere) return null;

  const { timeOfDay, weather } = atmosphere;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-[4]" aria-hidden="true">
      {/* Smooth Day/Night Color Grading & Horizon Lighting */}
      <div
        className="absolute inset-0 transition-all duration-[1800ms] ease-in-out"
        style={{ background: TIME_LIGHTING_OVERLAYS[timeOfDay] }}
      />
      {/* Directional Sun / Moon / Sunrise Celestial Light */}
      <div
        className="absolute inset-0 transition-all duration-[1800ms] ease-in-out"
        style={{ background: TIME_CELESTIAL_GLOW[timeOfDay].color }}
      />

      {/* Twinkling Pixel Stars at Night or during Starfall */}
      {(timeOfDay === 'night' || weather === 'starfall') && (
        <div className="absolute inset-x-0 top-0 h-[44%]">
          {NIGHT_STARS.map((star, idx) => (
            <span
              key={idx}
              className={`absolute block bg-[#e0f2fe] ${paused ? '' : 'animate-atmo-night-star'}`}
              style={{
                left: star.left,
                top: star.top,
                width: `${star.size}px`,
                height: `${star.size}px`,
                boxShadow: '0 0 6px rgba(186, 230, 253, 0.85)',
                animationDelay: star.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Weather Layer: Clear Sunlit Wind Motes */}
      {weather === 'clear' && !paused && (
        <div className="absolute inset-0">
          {WIND_MOTES.map((m, idx) => (
            <span
              key={idx}
              className="absolute block animate-atmo-wind-mote"
              style={{
                left: m.left,
                top: m.top,
                width: `${m.size}px`,
                height: `${m.size}px`,
                backgroundColor: timeOfDay === 'night' ? '#bae6fd' : '#fef08a',
                boxShadow: `0 0 6px ${timeOfDay === 'night' ? '#7dd3fc' : '#fde047'}`,
                animationDelay: m.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Weather Layer: Rain / Storm Rain Streaks + Distant Lightning */}
      {(weather === 'rain' || weather === 'storm') && (
        <>
          <div
            className="absolute inset-0 transition-opacity duration-1000"
            style={{
              background:
                weather === 'storm'
                  ? 'linear-gradient(180deg, rgba(15, 23, 42, 0.34) 0%, rgba(30, 27, 75, 0.22) 100%)'
                  : 'linear-gradient(180deg, rgba(14, 116, 144, 0.14) 0%, rgba(15, 23, 42, 0.18) 100%)',
            }}
          />
          {!paused &&
            RAIN_DROPS.map((drop, idx) => (
              <span
                key={idx}
                className={`absolute top-0 w-[1.5px] ${
                  weather === 'storm' ? 'animate-atmo-storm-rain' : 'animate-atmo-rain'
                }`}
                style={{
                  left: drop.left,
                  height: `${weather === 'storm' ? drop.h + 10 : drop.h}px`,
                  animationDelay: drop.delay,
                  background:
                    weather === 'storm'
                      ? 'linear-gradient(180deg, transparent, rgba(196, 181, 253, 0.85), rgba(224, 242, 254, 0.95))'
                      : 'linear-gradient(180deg, transparent, rgba(125, 211, 252, 0.72), rgba(224, 242, 254, 0.9))',
                }}
              />
            ))}
          {weather === 'storm' && !paused && (
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#e0e7ff]/80 via-[#c084fc]/30 to-transparent animate-atmo-lightning"
            />
          )}
        </>
      )}

      {/* Weather Layer: Volcanic Ember Ash */}
      {weather === 'ember_ash' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 100%, rgba(234, 88, 12, 0.26) 0%, rgba(153, 27, 27, 0.1) 46%, transparent 78%)',
            }}
          />
          {!paused &&
            EMBER_FLAKES.map((flake, idx) => (
              <span
                key={idx}
                className="absolute bottom-0 block animate-atmo-ember"
                style={
                  {
                    left: flake.left,
                    width: `${flake.size}px`,
                    height: `${flake.size}px`,
                    backgroundColor: idx % 3 === 0 ? '#fef08a' : '#fb923c',
                    boxShadow: '0 0 8px rgba(249, 115, 22, 0.95)',
                    animationDelay: flake.delay,
                    '--ember-x': flake.drift,
                  } as CSSProperties
                }
              />
            ))}
        </>
      )}

      {/* Weather Layer: Astral Starfall Meteors */}
      {weather === 'starfall' && !paused && (
        <div className="absolute inset-0">
          {STARFALL_STREAKS.map((st, idx) => (
            <span
              key={idx}
              className="absolute h-[2px] animate-atmo-starfall"
              style={{
                left: st.left,
                top: st.top,
                width: `${st.w}px`,
                animationDelay: st.delay,
                background:
                  'linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(103, 232, 249, 0.85) 35%, transparent 100%)',
                boxShadow: '0 0 8px rgba(103, 232, 249, 0.85)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function StageAtmosphereHud({
  atmosphere,
}: {
  atmosphere?: StageAtmosphereState;
}) {
  if (!atmosphere) return null;

  const timeDef = TIME_OF_DAY_DEFS[atmosphere.timeOfDay];
  const weatherDef = WEATHER_DEFS[atmosphere.weather];
  const isFreshShift = Date.now() - atmosphere.lastTransitionAt < 4000;

  return (
    <div
      className={`relative z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md px-3 py-1.5 text-[11px] backdrop-blur-md border transition-colors duration-500 ${
        isFreshShift
          ? 'bg-[#1a1829]/88 border-[#fde047]/70 shadow-[0_0_16px_rgba(250,204,21,0.22)]'
          : 'bg-[#0b101c]/78 border-[#2b3650]/85'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Time of Day */}
        <div className="inline-flex items-center gap-1.5">
          <span style={{ color: timeDef.accentHex }}>
            <TimeIcon timeOfDay={atmosphere.timeOfDay} className="w-3.5 h-3.5" />
          </span>
          <span className="font-semibold text-[#f3efe6]">{timeDef.name}</span>
        </div>

        <span className="text-[#475569]" aria-hidden="true">·</span>

        {/* Weather */}
        <div className="inline-flex items-center gap-1.5">
          <span style={{ color: weatherDef.accentHex }}>
            <WeatherIcon weather={atmosphere.weather} className="w-3.5 h-3.5" />
          </span>
          <span className="font-semibold text-[#f3efe6]">{weatherDef.name}</span>
        </div>
      </div>

      {/* Countdown to Next Visual Shift */}
      <div className="font-mono tabular-nums text-[10px] text-[#94a3b8] whitespace-nowrap">
        {isFreshShift && atmosphere.lastTransitionText
          ? <span className="text-[#fef08a] font-semibold">{atmosphere.lastTransitionText}</span>
          : `天象變化 ${atmosphere.nextShiftInSec}s`}
      </div>
    </div>
  );
}

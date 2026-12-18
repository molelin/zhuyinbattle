import { useState } from 'react';
import type { BattleLambPetState, LambSkillId, LambStageId } from '../shared/types.ts';
import { useChromaKeyedCombatVfx } from '../utils/chromaKeyVfx.ts';

export type LambCombatMood = 'joy' | 'anger' | 'sorrow' | 'delight' | 'calm';

export type LambEmoteBadgeKind =
  | 'joy_notes'
  | 'anger_vein'
  | 'sorrow_tear'
  | 'revive_cross'
  | 'delight_heart'
  | 'eureka_bulb';

export interface ResolvedLambExpression {
  mood: LambCombatMood;
  emote: LambEmoteBadgeKind | null;
  bodyAnimClass: string;
  castVfx: LambSkillId | 'petted' | null;
}

export const LAMB_PET_QUOTES: Record<LambStageId, string[]> = {
  ancient_forest: ['咩～好溫暖♡', '蹭蹭～加油喔！', '晨露送給你♪'],
  ember_ruins: ['咩嘿！交給我！', '圍巾暖呼呼的！', '一起衝呀！'],
  astral_sanctum: ['咩☆星光祝福你', '靈感快來囉～', '星輝閃閃發亮♪'],
};

export interface ResolveLambMoodInput {
  pet: BattleLambPetState;
  battleStatus: 'ongoing' | 'victory' | 'defeat';
  bossBroken: boolean;
  anyAllyDown: boolean;
  anyAllyCritical: boolean;
  isPetted: boolean;
  joyBurstActive: boolean;
  angerBurstActive: boolean;
  sorrowBurstActive: boolean;
  /** When false, ambient/party-wide moods animate the lamb's body without stacking duplicate emote bubbles on all 3 lambs */
  allowAmbientEmote?: boolean;
}

/**
 * Resolves each lamb's live 喜怒哀樂 (Joy / Anger / Sorrow / Delight) pixel emote,
 * squash-and-stretch body motion, and active skill-casting VFX.
 */
export function resolveLambExpression(input: ResolveLambMoodInput): ResolvedLambExpression {
  const {
    pet,
    battleStatus,
    bossBroken,
    anyAllyDown,
    anyAllyCritical,
    isPetted,
    joyBurstActive,
    angerBurstActive,
    sorrowBurstActive,
    allowAmbientEmote = true,
  } = input;

  // 1. Direct click/tap petting interaction on the battlefield -> instant Delight!
  if (isPetted) {
    return {
      mood: 'delight',
      emote: 'delight_heart',
      bodyAnimClass: 'animate-lamb-pet-happy',
      castVfx: 'petted',
    };
  }

  // 2. Active skill casting animations (highest combat clarity!)
  if (pet.actionState === 'charging_boss') {
    return {
      mood: 'anger',
      emote: 'anger_vein',
      bodyAnimClass: 'animate-lamb-ram-charge',
      castVfx: 'shield_bonk',
    };
  }

  if (pet.actionState === 'reviving') {
    return {
      mood: 'sorrow',
      emote: 'revive_cross',
      bodyAnimClass: 'animate-lamb-revive-hustle',
      castVfx: 'revive_helper',
    };
  }

  if (pet.actionState === 'running_to_ally') {
    if (pet.skillId === 'word_hint') {
      return {
        mood: 'delight',
        emote: 'eureka_bulb',
        bodyAnimClass: 'animate-lamb-eureka-float',
        castVfx: 'word_hint',
      };
    }
    if (pet.skillId === 'heal_nuzzle') {
      return {
        mood: 'delight',
        emote: 'delight_heart',
        bodyAnimClass: 'animate-lamb-nuzzle-hop',
        castVfx: 'heal_nuzzle',
      };
    }
    return {
      mood: 'joy',
      emote: 'revive_cross',
      bodyAnimClass: 'animate-lamb-nuzzle-hop',
      castVfx: 'revive_helper',
    };
  }

  if (pet.actionState === 'cheering') {
    return {
      mood: 'joy',
      emote: 'joy_notes',
      bodyAnimClass: 'animate-lamb-joy-hop',
      castVfx: null,
    };
  }

  // 3. Battle end reactions
  if (battleStatus === 'victory') {
    return {
      mood: 'joy',
      emote: allowAmbientEmote ? 'joy_notes' : null,
      bodyAnimClass: 'animate-lamb-joy-hop',
      castVfx: null,
    };
  }

  if (battleStatus === 'defeat') {
    return {
      mood: 'sorrow',
      emote: allowAmbientEmote ? 'sorrow_tear' : null,
      bodyAnimClass: 'animate-lamb-sorrow-shiver',
      castVfx: null,
    };
  }

  // 4. Reactive 喜怒哀樂 combat emotion bursts
  if (anyAllyDown || sorrowBurstActive) {
    return {
      mood: 'sorrow',
      emote: allowAmbientEmote ? 'sorrow_tear' : null,
      bodyAnimClass: 'animate-lamb-sorrow-shiver',
      castVfx: null,
    };
  }

  if (angerBurstActive) {
    return {
      mood: 'anger',
      emote: allowAmbientEmote ? 'anger_vein' : null,
      bodyAnimClass: 'animate-lamb-anger-stomp',
      castVfx: null,
    };
  }

  if (bossBroken || joyBurstActive) {
    return {
      mood: 'joy',
      emote: allowAmbientEmote ? 'joy_notes' : null,
      bodyAnimClass: 'animate-lamb-joy-hop',
      castVfx: null,
    };
  }

  if (anyAllyCritical) {
    return {
      mood: 'sorrow',
      emote: null,
      bodyAnimClass: 'animate-lamb-sorrow-shiver',
      castVfx: null,
    };
  }

  // 5. Calm personalized idle rhythm
  const idleClass =
    pet.lambId === 'ember_ruins'
      ? 'animate-lamb-idle-perky'
      : pet.lambId === 'astral_sanctum'
        ? 'animate-lamb-idle-dreamy'
        : 'animate-lamb-idle-gentle';

  return {
    mood: 'calm',
    emote: null,
    bodyAnimClass: idleClass,
    castVfx: null,
  };
}

/**
 * Crisp 16x16 HD-2D Pixel Emote Bubble (喜 / 怒 / 哀 / 樂 + 急救 / 靈感)
 * Inspired by classic JRPG floating pixel emotion icons.
 */
export function LambPixelEmoteBubble({
  emote,
}: {
  emote: LambEmoteBadgeKind;
}) {
  const isAnger = emote === 'anger_vein';
  const isSorrow = emote === 'sorrow_tear';
  const isRevive = emote === 'revive_cross';
  const isEureka = emote === 'eureka_bulb';
  const isHeart = emote === 'delight_heart';

  const frameBg = isAnger
    ? '#2b0d14'
    : isSorrow
      ? '#0d1b2e'
      : isRevive
        ? '#261e0b'
        : isEureka
          ? '#0f1f30'
          : isHeart
            ? '#2b1020'
            : '#221c0d';

  const frameBorder = isAnger
    ? '#fb7185'
    : isSorrow
      ? '#38bdf8'
      : isRevive
        ? '#facc15'
        : isEureka
          ? '#fde047'
          : isHeart
            ? '#f472b6'
            : '#facc15';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3.5 -right-1.5 z-30 animate-lamb-emote-pop"
      style={{
        filter: `drop-shadow(0 2px 4px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 5px ${frameBorder}88)`,
      }}
    >
      <div
        className="relative flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-md border"
        style={{
          backgroundColor: `${frameBg}ee`,
          borderColor: frameBorder,
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          style={{ imageRendering: 'pixelated' }}
        >
          {/* 喜：雀躍音符 + 金星 */}
          {emote === 'joy_notes' && (
            <>
              <rect x="6" y="3" width="6" height="2" fill="#fde047" />
              <rect x="6" y="5" width="1" height="6" fill="#facc15" />
              <rect x="11" y="5" width="1" height="5" fill="#facc15" />
              <rect x="4" y="10" width="3" height="3" fill="#fef08a" />
              <rect x="9" y="9" width="3" height="3" fill="#fef08a" />
              <rect x="2" y="3" width="1" height="1" fill="#ffffff" />
              <rect x="13" y="2" width="1" height="1" fill="#ffffff" />
              <rect x="13" y="13" width="1" height="1" fill="#fde047" />
            </>
          )}

          {/* 怒：經典像素爆青筋 💢 + 熱氣 */}
          {emote === 'anger_vein' && (
            <>
              {/* Top-left angle */}
              <rect x="3" y="5" width="3" height="1" fill="#fb7185" />
              <rect x="5" y="3" width="1" height="3" fill="#fb7185" />
              <rect x="4" y="4" width="1" height="1" fill="#fecdd3" />
              {/* Top-right angle */}
              <rect x="10" y="3" width="1" height="3" fill="#fb7185" />
              <rect x="10" y="5" width="3" height="1" fill="#fb7185" />
              <rect x="11" y="4" width="1" height="1" fill="#fecdd3" />
              {/* Bottom-left angle */}
              <rect x="3" y="10" width="3" height="1" fill="#f43f5e" />
              <rect x="5" y="10" width="1" height="3" fill="#f43f5e" />
              {/* Bottom-right angle */}
              <rect x="10" y="10" width="3" height="1" fill="#f43f5e" />
              <rect x="10" y="10" width="1" height="3" fill="#f43f5e" />
              {/* Center flash */}
              <rect x="7" y="7" width="2" height="2" fill="#fef08a" />
            </>
          )}

          {/* 哀：淚滴 + 焦急汗珠 */}
          {emote === 'sorrow_tear' && (
            <>
              <rect x="7" y="2" width="2" height="2" fill="#bae6fd" />
              <rect x="6" y="4" width="4" height="2" fill="#7dd3fc" />
              <rect x="5" y="6" width="6" height="4" fill="#38bdf8" />
              <rect x="6" y="10" width="4" height="2" fill="#0284c7" />
              <rect x="7" y="12" width="2" height="1" fill="#0369a1" />
              {/* Gloss highlight */}
              <rect x="6" y="6" width="1" height="2" fill="#ffffff" />
              <rect x="7" y="5" width="1" height="1" fill="#e0f2fe" />
              {/* Tiny side droplet */}
              <rect x="12" y="4" width="1" height="2" fill="#7dd3fc" />
              <rect x="12" y="6" width="2" height="2" fill="#38bdf8" />
            </>
          )}

          {/* 急救十字 + 閃光 */}
          {emote === 'revive_cross' && (
            <>
              <rect x="6" y="2" width="4" height="12" fill="#facc15" />
              <rect x="2" y="6" width="12" height="4" fill="#facc15" />
              <rect x="7" y="3" width="2" height="10" fill="#fef9c3" />
              <rect x="3" y="7" width="10" height="2" fill="#fef9c3" />
              <rect x="12" y="2" width="2" height="2" fill="#38bdf8" />
            </>
          )}

          {/* 樂：粉紅像素愛心 + 亮點 */}
          {emote === 'delight_heart' && (
            <>
              <rect x="3" y="4" width="4" height="2" fill="#fb7185" />
              <rect x="9" y="4" width="4" height="2" fill="#fb7185" />
              <rect x="2" y="6" width="12" height="3" fill="#f43f5e" />
              <rect x="3" y="9" width="10" height="2" fill="#f43f5e" />
              <rect x="5" y="11" width="6" height="2" fill="#e11d48" />
              <rect x="7" y="13" width="2" height="1" fill="#e11d48" />
              <rect x="4" y="5" width="2" height="1" fill="#ffe4e6" />
              <rect x="3" y="6" width="1" height="1" fill="#ffffff" />
            </>
          )}

          {/* 靈感：閃亮像素燈泡 */}
          {emote === 'eureka_bulb' && (
            <>
              <rect x="6" y="2" width="4" height="1" fill="#fef08a" />
              <rect x="5" y="3" width="6" height="2" fill="#fde047" />
              <rect x="4" y="5" width="8" height="3" fill="#facc15" />
              <rect x="5" y="8" width="6" height="2" fill="#eab308" />
              <rect x="6" y="10" width="4" height="2" fill="#94a3b8" />
              <rect x="7" y="12" width="2" height="1" fill="#64748b" />
              {/* Filament highlight */}
              <rect x="6" y="4" width="2" height="2" fill="#ffffff" />
              {/* Rays */}
              <rect x="2" y="4" width="1" height="1" fill="#fef08a" />
              <rect x="13" y="4" width="1" height="1" fill="#fef08a" />
              <rect x="7" y="0" width="2" height="1" fill="#fef08a" />
            </>
          )}
        </svg>

        {/* Little speech pointer tail */}
        <span
          className="absolute -bottom-1 left-1.5 w-2 h-2 rotate-45 border-r border-b"
          style={{
            backgroundColor: frameBg,
            borderColor: frameBorder,
          }}
        />
      </div>
    </div>
  );
}

/**
 * Bespoke HD-2D Pixel Skill-Casting & Petting Interactive Particle Overlays
 * Positioned tightly around the companion lamb with compositor-only animations.
 */
export function LambCastInteractionVfx({
  castVfx,
}: {
  castVfx: LambSkillId | 'petted' | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const lambBlessingUrl = useChromaKeyedCombatVfx('lamb_blessing');

  if (!castVfx) return null;

  const renderHd2dBlessingAura = (alt: string, filter: string, sizeClass = 'w-16 h-16 sm:w-20 sm:h-20') =>
    lambBlessingUrl && !imgFailed ? (
      <img
        src={lambBlessingUrl}
        alt={alt}
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`pixel-art pointer-events-none select-none object-contain absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 animate-lamb-cast-ring ${sizeClass}`}
        style={{ imageRendering: 'pixelated', filter }}
      />
    ) : null;

  if (castVfx === 'heal_nuzzle' || castVfx === 'petted') {
    const isPet = castVfx === 'petted';
    return (
      <div aria-hidden="true" className="pointer-events-none absolute -inset-3 z-20">
        {renderHd2dBlessingAura(
          isPet ? '小羊摸頭愛心星光' : '小羊蹭蹭治癒光環',
          isPet
            ? 'drop-shadow(0 0 12px rgba(244,114,182,0.92))'
            : 'hue-rotate(-58deg) saturate(1.18) drop-shadow(0 0 12px rgba(52,211,153,0.9))',
        )}
        {/* Soft heal/love ripple ring beneath hooves */}
        <span
          className="absolute left-1/2 bottom-0.5 -translate-x-1/2 w-10 h-3 rounded-full border animate-lamb-cast-ring"
          style={{
            borderColor: isPet ? 'rgba(244, 114, 182, 0.9)' : 'rgba(52, 211, 153, 0.9)',
            boxShadow: isPet
              ? '0 0 10px rgba(244, 114, 182, 0.7)'
              : '0 0 10px rgba(52, 211, 153, 0.7)',
          }}
        />
        {/* Rising pixel hearts & dew sparkles */}
        <span
          className="absolute left-1 top-2 w-2 h-2 rounded-[1px] animate-lamb-spark-rise"
          style={{
            backgroundColor: isPet ? '#fb7185' : '#34d399',
            boxShadow: isPet ? '0 0 6px #fb7185' : '0 0 6px #34d399',
          }}
        />
        <span
          className="absolute right-1.5 top-3 w-2 h-2 rounded-[1px] animate-lamb-spark-rise"
          style={{
            animationDelay: '160ms',
            backgroundColor: '#fef08a',
            boxShadow: '0 0 6px #fde047',
          }}
        />
        <span
          className="absolute left-1/2 -top-1 w-1.5 h-1.5 rounded-[1px] animate-lamb-spark-rise"
          style={{
            animationDelay: '280ms',
            backgroundColor: '#f472b6',
            boxShadow: '0 0 6px #f472b6',
          }}
        />
      </div>
    );
  }

  if (castVfx === 'word_hint') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute -inset-3 z-20">
        {renderHd2dBlessingAura(
          '小羊靈感星輝光環',
          'hue-rotate(175deg) saturate(1.2) brightness(1.12) drop-shadow(0 0 12px rgba(56,189,248,0.92))',
        )}
        {/* Starlight eureka ring */}
        <span
          className="absolute left-1/2 bottom-0.5 -translate-x-1/2 w-11 h-3 rounded-full border animate-lamb-cast-ring"
          style={{
            borderColor: 'rgba(56, 189, 248, 0.9)',
            boxShadow: '0 0 12px rgba(250, 204, 21, 0.65)',
          }}
        />
        {/* Orbiting golden stardust pixels */}
        <span
          className="absolute left-0 top-3 w-2 h-2 rotate-45 animate-lamb-spark-rise"
          style={{ backgroundColor: '#38bdf8', boxShadow: '0 0 8px #38bdf8' }}
        />
        <span
          className="absolute right-0.5 top-1 w-2 h-2 rotate-45 animate-lamb-spark-rise"
          style={{
            animationDelay: '180ms',
            backgroundColor: '#fde047',
            boxShadow: '0 0 8px #fde047',
          }}
        />
      </div>
    );
  }

  if (castVfx === 'revive_helper') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute -inset-3 z-20">
        {renderHd2dBlessingAura(
          '小羊急救聖光環',
          'hue-rotate(-18deg) saturate(1.25) brightness(1.15) drop-shadow(0 0 14px rgba(250,204,21,0.95))',
        )}
        {/* Golden urgent rescue halo */}
        <span
          className="absolute left-1/2 bottom-0.5 -translate-x-1/2 w-11 h-3.5 rounded-full border-2 animate-lamb-cast-ring"
          style={{
            borderColor: 'rgba(250, 204, 21, 0.92)',
            boxShadow: '0 0 12px rgba(250, 204, 21, 0.7)',
          }}
        />
        <span
          className="absolute left-1 top-2 w-1.5 h-1.5 animate-lamb-spark-rise"
          style={{ backgroundColor: '#fef08a', boxShadow: '0 0 6px #facc15' }}
        />
        <span
          className="absolute right-1 top-4 w-1.5 h-1.5 animate-lamb-spark-rise"
          style={{
            animationDelay: '200ms',
            backgroundColor: '#38bdf8',
            boxShadow: '0 0 6px #38bdf8',
          }}
        />
      </div>
    );
  }

  // shield_bonk: fiery ram aura sparks (paired with existing speedlines & impact flash)
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-3 z-20">
      {renderHd2dBlessingAura(
        '小羊撞盾火花光環',
        'hue-rotate(-32deg) saturate(1.45) brightness(1.1) drop-shadow(0 0 12px rgba(249,115,22,0.92))',
        'w-14 h-14 sm:w-18 sm:h-18',
      )}
      <span
        className="absolute -right-1 top-2 w-2 h-2 rotate-45 animate-lamb-spark-rise"
        style={{ backgroundColor: '#fb923c', boxShadow: '0 0 8px #f97316' }}
      />
      <span
        className="absolute left-0 bottom-2 w-2 h-2 rotate-45 animate-lamb-spark-rise"
        style={{
          animationDelay: '120ms',
          backgroundColor: '#fef08a',
          boxShadow: '0 0 8px #facc15',
        }}
      />
    </div>
  );
}

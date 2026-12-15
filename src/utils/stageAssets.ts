import type { StageId } from '../shared/types.ts';

import vfxHitNormalRaw from '../assets/vfx/vfx_hit_normal.png';
import vfxHitCritRaw from '../assets/vfx/vfx_hit_crit.png';
import vfxHealRaw from '../assets/vfx/vfx_heal.png';
import vfxShieldBreakRaw from '../assets/vfx/vfx_shield_break.png';
import statusPoisonRaw from '../assets/vfx/status_poison.png';
import statusBurnRaw from '../assets/vfx/status_burn.png';
import statusBuffAtkRaw from '../assets/vfx/status_buff_atk.png';
import statusDebuffDefRaw from '../assets/vfx/status_debuff_def.png';

import titleVistaImg from '../assets/images/hd2d_title_vista_1797212870907.jpg';
import ancientForestImg from '../assets/images/hd2d_ancient_forest_1797212874135.jpg';
import emberRuinsImg from '../assets/images/hd2d_ember_ruins_1797212873422.jpg';
import astralSanctumImg from '../assets/images/hd2d_astral_sanctum_1797212872905.jpg';

export const TITLE_VISTA_IMAGE = titleVistaImg;

export const STAGE_BACKDROPS: Record<StageId, string> = {
  ancient_forest: ancientForestImg,
  ember_ruins: emberRuinsImg,
  astral_sanctum: astralSanctumImg,
};

export const STAGE_FALLBACK_GRADIENTS: Record<StageId, string> = {
  ancient_forest: 'linear-gradient(180deg, #0d1d1c 0%, #152c27 52%, #1d241c 100%)',
  ember_ruins: 'linear-gradient(180deg, #1d141b 0%, #3a2117 55%, #231914 100%)',
  astral_sanctum: 'linear-gradient(180deg, #0d1324 0%, #19243d 52%, #12151f 100%)',
};

export type CombatVfxAssetKey =
  | 'hit_normal'
  | 'hit_crit'
  | 'heal'
  | 'shield_break'
  | 'status_poison'
  | 'status_burn'
  | 'status_buff_atk'
  | 'status_debuff_def';

export type ChromaKeyMode = 'green' | 'magenta' | 'magenta_preserve_purple';

export interface CombatVfxAssetSpec {
  src: string;
  keyMode: ChromaKeyMode;
  maxDim: number;
}

/**
 * Centralized registry of 32-bit pixel combat hit/heal/break VFX & status icons.
 * - `vfx_heal.png` and `status_poison.png` use pure magenta (#FF00FF) chroma backgrounds.
 * - The remaining 6 assets use pure bright green (#00FF00) chroma backgrounds.
 */
export const COMBAT_VFX_ASSETS: Record<CombatVfxAssetKey, CombatVfxAssetSpec> = {
  hit_normal: {
    src: vfxHitNormalRaw,
    keyMode: 'green',
    maxDim: 320,
  },
  hit_crit: {
    src: vfxHitCritRaw,
    keyMode: 'green',
    maxDim: 384,
  },
  heal: {
    src: vfxHealRaw,
    keyMode: 'magenta',
    maxDim: 320,
  },
  shield_break: {
    src: vfxShieldBreakRaw,
    keyMode: 'green',
    maxDim: 360,
  },
  status_poison: {
    src: statusPoisonRaw,
    keyMode: 'magenta_preserve_purple',
    maxDim: 224,
  },
  status_burn: {
    src: statusBurnRaw,
    keyMode: 'green',
    maxDim: 224,
  },
  status_buff_atk: {
    src: statusBuffAtkRaw,
    keyMode: 'green',
    maxDim: 224,
  },
  status_debuff_def: {
    src: statusDebuffDefRaw,
    keyMode: 'green',
    maxDim: 224,
  },
};

export {
  vfxHitNormalRaw as VFX_HIT_NORMAL_IMAGE,
  vfxHitCritRaw as VFX_HIT_CRIT_IMAGE,
  vfxHealRaw as VFX_HEAL_IMAGE,
  vfxShieldBreakRaw as VFX_SHIELD_BREAK_IMAGE,
  statusPoisonRaw as STATUS_POISON_IMAGE,
  statusBurnRaw as STATUS_BURN_IMAGE,
  statusBuffAtkRaw as STATUS_BUFF_ATK_IMAGE,
  statusDebuffDefRaw as STATUS_DEBUFF_DEF_IMAGE,
};

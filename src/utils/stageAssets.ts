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
import babelAbyssImg from '../assets/images/hd2d_babel_abyss_1797498347399.jpg';

import vfxBabelVortexRaw from '../assets/images/vfx_babel_vortex_1797594415014.jpg';
import vfxBabelJawRaw from '../assets/images/vfx_babel_jaw_1797594418625.jpg';
import vfxBabelBlackflameRaw from '../assets/images/vfx_babel_blackflame_1797594418148.jpg';
import vfxBabelCataclysmRaw from '../assets/images/vfx_babel_cataclysm_1797594420229.jpg';
import vfxHeroArcaneSigilRaw from '../assets/images/vfx_hero_arcane_sigil_1797594420177.jpg';
import vfxHeroCrossSlashRaw from '../assets/images/vfx_hero_cross_slash_1797594420315.jpg';
import vfxBibleHolyCrossRaw from '../assets/images/vfx_bible_holy_cross_1797594957124.jpg';
import vfxWordStarburstRaw from '../assets/images/vfx_word_starburst_1797594956124.jpg';
import vfxAegisBarrierRaw from '../assets/images/vfx_aegis_barrier_1797594960606.jpg';
import vfxLambBlessingRaw from '../assets/images/vfx_lamb_blessing_burst_1797594959213.jpg';
import vfxTreantSporeUltRaw from '../assets/images/vfx_treant_spore_ult_1797595601920.jpg';
import vfxDrakeInfernoUltRaw from '../assets/images/vfx_drake_inferno_ult_1797595604438.jpg';
import vfxArchonJudgmentUltRaw from '../assets/images/vfx_archon_judgment_ult_1797595603756.jpg';

export const TITLE_VISTA_IMAGE = titleVistaImg;

export const STAGE_BACKDROPS: Record<StageId, string> = {
  ancient_forest: ancientForestImg,
  ember_ruins: emberRuinsImg,
  astral_sanctum: astralSanctumImg,
  babel_abyss: babelAbyssImg,
};

export const STAGE_FALLBACK_GRADIENTS: Record<StageId, string> = {
  ancient_forest: 'linear-gradient(180deg, #0d1d1c 0%, #152c27 52%, #1d241c 100%)',
  ember_ruins: 'linear-gradient(180deg, #1d141b 0%, #3a2117 55%, #231914 100%)',
  astral_sanctum: 'linear-gradient(180deg, #0d1324 0%, #19243d 52%, #12151f 100%)',
  babel_abyss: 'linear-gradient(180deg, #120821 0%, #24103a 52%, #180d1c 100%)',
};

export type CombatVfxAssetKey =
  | 'hit_normal'
  | 'hit_crit'
  | 'heal'
  | 'shield_break'
  | 'status_poison'
  | 'status_burn'
  | 'status_buff_atk'
  | 'status_debuff_def'
  | 'babel_vortex'
  | 'babel_jaw'
  | 'babel_blackflame'
  | 'babel_cataclysm'
  | 'hero_arcane_sigil'
  | 'hero_cross_slash'
  | 'bible_holy_cross'
  | 'word_starburst'
  | 'aegis_barrier'
  | 'lamb_blessing'
  | 'treant_spore_ult'
  | 'drake_inferno_ult'
  | 'archon_judgment_ult';

export type ChromaKeyMode = 'green' | 'magenta' | 'magenta_preserve_purple';

export interface CombatVfxAssetSpec {
  src: string;
  keyMode: ChromaKeyMode;
  maxDim: number;
}

/**
 * Centralized registry of 32-bit pixel combat hit/heal/break VFX, status icons,
 * Final Boss Babel Leviathan signature VFX, and Hero mid-tier skill VFX.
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
  babel_vortex: {
    src: vfxBabelVortexRaw,
    keyMode: 'green',
    maxDim: 420,
  },
  babel_jaw: {
    src: vfxBabelJawRaw,
    keyMode: 'green',
    maxDim: 420,
  },
  babel_blackflame: {
    src: vfxBabelBlackflameRaw,
    keyMode: 'green',
    maxDim: 560,
  },
  babel_cataclysm: {
    src: vfxBabelCataclysmRaw,
    keyMode: 'green',
    maxDim: 460,
  },
  hero_arcane_sigil: {
    src: vfxHeroArcaneSigilRaw,
    keyMode: 'magenta_preserve_purple',
    maxDim: 420,
  },
  hero_cross_slash: {
    src: vfxHeroCrossSlashRaw,
    keyMode: 'green',
    maxDim: 400,
  },
  bible_holy_cross: {
    src: vfxBibleHolyCrossRaw,
    keyMode: 'green',
    maxDim: 440,
  },
  word_starburst: {
    src: vfxWordStarburstRaw,
    keyMode: 'green',
    maxDim: 380,
  },
  aegis_barrier: {
    src: vfxAegisBarrierRaw,
    keyMode: 'magenta',
    maxDim: 340,
  },
  lamb_blessing: {
    src: vfxLambBlessingRaw,
    keyMode: 'green',
    maxDim: 280,
  },
  treant_spore_ult: {
    src: vfxTreantSporeUltRaw,
    keyMode: 'magenta',
    maxDim: 480,
  },
  drake_inferno_ult: {
    src: vfxDrakeInfernoUltRaw,
    keyMode: 'green',
    maxDim: 480,
  },
  archon_judgment_ult: {
    src: vfxArchonJudgmentUltRaw,
    keyMode: 'green',
    maxDim: 480,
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

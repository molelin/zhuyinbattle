import type { StageId } from '../shared/types.ts';

export const TITLE_VISTA_IMAGE = '/src/assets/images/hd2d_title_vista_1797212870907.jpg';

export const STAGE_BACKDROPS: Record<StageId, string> = {
  ancient_forest: '/src/assets/images/hd2d_ancient_forest_1797212874135.jpg',
  ember_ruins: '/src/assets/images/hd2d_ember_ruins_1797212873422.jpg',
  astral_sanctum: '/src/assets/images/hd2d_astral_sanctum_1797212872905.jpg',
};

export const STAGE_FALLBACK_GRADIENTS: Record<StageId, string> = {
  ancient_forest: 'linear-gradient(180deg, #0d1d1c 0%, #152c27 52%, #1d241c 100%)',
  ember_ruins: 'linear-gradient(180deg, #1d141b 0%, #3a2117 55%, #231914 100%)',
  astral_sanctum: 'linear-gradient(180deg, #0d1324 0%, #19243d 52%, #12151f 100%)',
};

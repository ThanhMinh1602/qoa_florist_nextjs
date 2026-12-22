import { lazy } from 'react'

/**
 * effectId → scene 3D (lazy: mỗi scene một chunk, chỉ tải khi mở thiệp hiệu ứng đó).
 * Thêm scene mới: thêm 1 dòng ở đây + hiệu ứng trong constants/effects.js, gắn vào dịp
 * (constants/occasions.js + OCCASION_EFFECTS ở src/legacy-api/utils/cardPayload.js). Xem stage/README.md.
 */
export const SCENES = {
  rose_bloom: lazy(() => import('../scenes/rose_bloom/Scene.jsx')),
  petal_rain: lazy(() => import('../scenes/petal_rain/Scene.jsx')),
  starry_sky: lazy(() => import('../scenes/starry_sky/Scene.jsx')),
  fireworks: lazy(() => import('../scenes/fireworks/Scene.jsx')),
  lanterns: lazy(() => import('../scenes/lanterns/Scene.jsx')),
  giftbox: lazy(() => import('../scenes/giftbox/Scene.jsx')),
  cake: lazy(() => import('../scenes/cake/Scene.jsx')),
  balloons: lazy(() => import('../scenes/balloons/Scene.jsx')),
  graduation_caps: lazy(() => import('../scenes/graduation_caps/Scene.jsx')),
  diploma_scroll: lazy(() => import('../scenes/diploma_scroll/Scene.jsx')),
  chalkboard: lazy(() => import('../scenes/chalkboard/Scene.jsx')),
  paper_cranes: lazy(() => import('../scenes/paper_cranes/Scene.jsx')),
  tet_blossoms: lazy(() => import('../scenes/tet_blossoms/Scene.jsx')),
  mid_autumn: lazy(() => import('../scenes/mid_autumn/Scene.jsx')),
  christmas_snow: lazy(() => import('../scenes/christmas_snow/Scene.jsx')),
  wedding_rings: lazy(() => import('../scenes/wedding_rings/Scene.jsx')),
  rainbow_after_rain: lazy(() => import('../scenes/rainbow_after_rain/Scene.jsx')),
  beating_heart: lazy(() => import('../scenes/beating_heart/Scene.jsx')),
  particle_morph: lazy(() => import('../scenes/particle_morph/Scene.jsx')),
  love_letter: lazy(() => import('../scenes/love_letter/Scene.jsx')),
  red_string: lazy(() => import('../scenes/red_string/Scene.jsx')),
  neon_heart: lazy(() => import('../scenes/neon_heart/Scene.jsx')),
  love_lock: lazy(() => import('../scenes/love_lock/Scene.jsx')),
  sakura_heart: lazy(() => import('../scenes/sakura_heart/Scene.jsx')),
  love_code: lazy(() => import('../scenes/love_code/Scene.jsx')),
  butterfly_heart: lazy(() => import('../scenes/butterfly_heart/Scene.jsx')),
  heart_tunnel: lazy(() => import('../scenes/heart_tunnel/Scene.jsx')),
  infinity_ribbon: lazy(() => import('../scenes/infinity_ribbon/Scene.jsx')),
}

export function hasStageScene(effectId) {
  return Object.hasOwn(SCENES, effectId)
}

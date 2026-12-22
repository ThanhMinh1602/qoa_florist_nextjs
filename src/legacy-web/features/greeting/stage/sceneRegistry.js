import { lazy } from 'react'

/**
 * topicId → scene 3D (lazy: mỗi scene một chunk, chỉ tải khi mở thiệp chủ đề đó).
 * Thêm scene mới: thêm 1 dòng ở đây + topic trong constants/topics.js (+ id ở
 * src/legacy-api/utils/cardPayload.js). Xem stage/README.md.
 */
export const SCENES = {
  rose_bloom: lazy(() => import('../scenes/rose_bloom/Scene.jsx')),
  petal_rain: lazy(() => import('../scenes/petal_rain/Scene.jsx')),
  starry_sky: lazy(() => import('../scenes/starry_sky/Scene.jsx')),
  fireworks: lazy(() => import('../scenes/fireworks/Scene.jsx')),
  lanterns: lazy(() => import('../scenes/lanterns/Scene.jsx')),
  giftbox: lazy(() => import('../scenes/giftbox/Scene.jsx')),
  cake: lazy(() => import('../scenes/cake/Scene.jsx')),
}

export function hasStageScene(topicId) {
  return Object.hasOwn(SCENES, topicId)
}

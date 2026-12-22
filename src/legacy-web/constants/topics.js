import { getEffectById } from './effects.js'
import { getOccasionById, LEGACY_TOPICS } from './occasions.js'

/**
 * card.topicId → { name, icon, ... } để hiển thị nhãn.
 * topicId mới là dịp (constants/occasions.js); thiệp cũ có topicId là hiệu ứng (constants/effects.js)
 * — riêng 'birthday' cũ hiển thị là dịp Sinh nhật như trước.
 */
export function getTopicById(topicId) {
  return getOccasionById(topicId) ?? getEffectById(topicId) ?? getOccasionById(LEGACY_TOPICS[topicId]?.[0])
}

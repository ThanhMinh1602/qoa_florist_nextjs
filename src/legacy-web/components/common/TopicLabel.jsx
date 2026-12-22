import MaterialIcon from './MaterialIcon'
import { getTopicById } from '../../constants/topics'
import { getEffectById } from '../../constants/effects'

/** Hiển thị icon Material + tên dịp (thêm " · hiệu ứng" khi truyền effectId) */
function TopicLabel({ topicId, effectId, topic, className = '', iconClassName = 'text-[1.1em]' }) {
  const resolved = topic ?? getTopicById(topicId)
  if (!resolved) {
    return <span className={className}>{topicId || '—'}</span>
  }
  const effect = effectId && effectId !== resolved.id ? getEffectById(effectId) : null

  return (
    <span className={['inline-flex items-center gap-1', className].filter(Boolean).join(' ')}>
      <MaterialIcon name={resolved.icon || 'style'} className={iconClassName} />
      <span>{effect ? `${resolved.name} · ${effect.name}` : resolved.name}</span>
    </span>
  )
}

export default TopicLabel

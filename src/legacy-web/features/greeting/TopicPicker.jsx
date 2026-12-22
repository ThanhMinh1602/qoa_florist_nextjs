import MaterialIcon from '../../components/common/MaterialIcon'
import './TopicPicker.css'

const FALLBACK_THUMB = 'linear-gradient(160deg, #4a3020, #b08968)'

/** Lưới chọn chủ đề thiệp — thumbnail gradient động (CSS, không tải three). */
function TopicPicker({ topics, value, onChange, className = '' }) {
  return (
    <div className={['topic-picker', className].filter(Boolean).join(' ')} role="group" aria-label="Chủ đề thiệp">
      {topics.map((topic) => {
        const selected = topic.id === value
        return (
          <button
            key={topic.id}
            type="button"
            aria-pressed={selected}
            title={topic.description}
            onClick={() => onChange(topic.id)}
            className={['topic-tile', selected ? 'is-selected' : ''].filter(Boolean).join(' ')}
          >
            <span className="topic-tile__thumb" style={{ '--thumb': topic.thumb || FALLBACK_THUMB }}>
              <MaterialIcon name={topic.icon} className="topic-tile__icon" />
              {topic.effect === '3d' ? <span className="topic-tile__badge">3D</span> : null}
            </span>
            <span className="topic-tile__name">{topic.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export default TopicPicker

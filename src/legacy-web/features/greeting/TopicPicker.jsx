import MaterialIcon from '../../components/common/MaterialIcon'
import { getEffectById } from '../../constants/effects'
import { getOccasionById, OCCASIONS } from '../../constants/occasions'
import './TopicPicker.css'

const FALLBACK_THUMB = 'linear-gradient(160deg, #4a3020, #b08968)'
const STORAGE_KEY = 'qoa:last-card-theme'

/** { occasionId, effectId } hợp lệ — mặc định dịp đầu tiên, hiệu ứng đầu của dịp. */
function normalizeTheme(value) {
  const occasion = getOccasionById(value?.occasionId) ?? OCCASIONS[0]
  const effectId = occasion.effects.includes(value?.effectId) ? value.effectId : occasion.effects[0]
  return { occasionId: occasion.id, effectId }
}

/** Lựa chọn dịp + hiệu ứng lần trước (localStorage). Dùng làm initializer cho useState. */
export function readLastTheme() {
  try {
    return normalizeTheme(JSON.parse(window.localStorage.getItem(STORAGE_KEY)))
  } catch {
    return normalizeTheme(null)
  }
}

export function saveLastTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(theme))
  } catch {
    // Safari private / storage đầy: bỏ qua, chỉ mất "nhớ lựa chọn".
  }
}

/**
 * Chọn thiệp 2 bước: dịp (lưới) → hiệu ứng của dịp đó.
 * onChange({ occasionId, effectId }). Đổi dịp: giữ hiệu ứng nếu dịp mới cũng có, không thì lấy hiệu ứng đầu.
 */
function TopicPicker({ occasionId, effectId, onChange, className = '' }) {
  const occasion = getOccasionById(occasionId)

  function selectOccasion(nextId) {
    if (nextId === occasionId) return
    onChange(normalizeTheme({ occasionId: nextId, effectId }))
  }

  return (
    <div className={['theme-picker', className].filter(Boolean).join(' ')}>
      <section aria-labelledby="theme-picker-occasion">
        <h3 id="theme-picker-occasion" className="theme-picker__heading">Dịp tặng</h3>
        <div className="topic-picker" role="group" aria-labelledby="theme-picker-occasion">
          {OCCASIONS.map((item) => {
            const selected = item.id === occasionId
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                title={item.description}
                onClick={() => selectOccasion(item.id)}
                className={['topic-tile', selected ? 'is-selected' : ''].filter(Boolean).join(' ')}
                style={{ '--tile-accent': item.accent }}
              >
                <span className="topic-tile__thumb" style={{ '--thumb': item.thumb || FALLBACK_THUMB }}>
                  <MaterialIcon name={item.icon} className="topic-tile__icon" />
                  <span className="topic-tile__badge">{item.effects.length} hiệu ứng</span>
                </span>
                <span className="topic-tile__name">{item.name}</span>
              </button>
            )
          })}
        </div>
      </section>

      {occasion ? (
        <section className="theme-picker__effects" aria-labelledby="theme-picker-effect">
          <h3 id="theme-picker-effect" className="theme-picker__heading">
            Hiệu ứng cho {occasion.name.toLocaleLowerCase('vi')}
          </h3>
          {/* key theo dịp → danh sách hiệu ứng mới chạy lại animation vào */}
          <div key={occasion.id} className="effect-list" role="group" aria-labelledby="theme-picker-effect">
            {occasion.effects.map((id, index) => {
              const effect = getEffectById(id)
              if (!effect) return null
              const selected = id === effectId
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange({ occasionId: occasion.id, effectId: id })}
                  className={['effect-card', selected ? 'is-selected' : ''].filter(Boolean).join(' ')}
                  style={{ '--i': index, '--tile-accent': effect.accent }}
                >
                  <span className="effect-card__thumb" style={{ '--thumb': effect.thumb || FALLBACK_THUMB }}>
                    <MaterialIcon name={effect.icon} className="effect-card__icon" />
                  </span>
                  <span className="effect-card__text">
                    <span className="effect-card__name">
                      {effect.name}
                      {effect.renderer !== 'particles' ? <span className="effect-card__tag">3D</span> : null}
                    </span>
                    <span className="effect-card__desc">{effect.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

export default TopicPicker

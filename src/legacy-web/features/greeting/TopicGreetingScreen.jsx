import { lazy, Suspense } from 'react'
import BirthdayScreen from './BirthdayScreen'
import { hasStageScene } from './stage/sceneRegistry'
import { getEffectById } from '../../constants/effects'
import { resolveCardTheme } from '../../constants/occasions'

// three/r3f chỉ tải khi thiệp là ngân hà / scene 3D — thiệp sinh nhật không phải kéo bundle 3D.
const GalaxyOfLoveScreen = lazy(() => import('./GalaxyOfLoveScreen'))
const GreetingStage = lazy(() => import('./stage/GreetingStage'))

/**
 * Chọn màn thiệp theo hiệu ứng (ngân hà / chữ hạt sinh nhật / scene 3D qua GreetingStage).
 * topicId = dịp (hoặc id cũ), effectId = hiệu ứng — thiếu effectId thì suy từ topicId (thiệp cũ).
 */
function TopicGreetingScreen({ topicId = 'birthday', effectId: rawEffectId, headline: rawHeadline, ...props }) {
  const { occasion, effectId, headline } = resolveCardTheme({ topicId, effectId: rawEffectId, headline: rawHeadline })

  if (effectId === 'galaxy_love') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <GalaxyOfLoveScreen {...props} />
      </Suspense>
    )
  }

  if (hasStageScene(effectId)) {
    const { recipientName, senderName, message, messages, keywords, music, preview } = props
    const effect = getEffectById(effectId)
    return (
      <Suspense fallback={<div className={preview ? 'h-full bg-black' : 'min-h-dvh bg-black'} />}>
        <GreetingStage
          sceneId={effectId}
          preview={Boolean(preview)}
          intro={effect?.intro}
          cardStyle={effect?.cardStyle}
          data={{
            recipientName,
            senderName,
            message,
            messages,
            keywords,
            music,
            accent: effect?.accent,
            occasion: occasion ? { id: occasion.id, name: occasion.name, headline } : null,
          }}
        />
      </Suspense>
    )
  }

  return <BirthdayScreen {...props} />
}

export default TopicGreetingScreen

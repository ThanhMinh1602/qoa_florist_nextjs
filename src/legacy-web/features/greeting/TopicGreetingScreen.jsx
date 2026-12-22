import { lazy, Suspense } from 'react'
import BirthdayScreen from './BirthdayScreen'
import { hasStageScene } from './stage/sceneRegistry'
import { getTopicById } from '../../constants/topics'

// three/r3f chỉ tải khi thiệp là ngân hà / scene 3D — thiệp sinh nhật không phải kéo bundle 3D.
const GalaxyOfLoveScreen = lazy(() => import('./GalaxyOfLoveScreen'))
const GreetingStage = lazy(() => import('./stage/GreetingStage'))

/** Chọn màn thiệp theo chủ đề (sinh nhật / ngân hà / scene 3D qua GreetingStage). */
function TopicGreetingScreen({ topicId = 'birthday', ...props }) {
  if (topicId === 'galaxy_love') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <GalaxyOfLoveScreen {...props} />
      </Suspense>
    )
  }

  if (hasStageScene(topicId)) {
    const { recipientName, senderName, message, messages, keywords, music, preview } = props
    return (
      <Suspense fallback={<div className={preview ? 'h-full bg-black' : 'min-h-dvh bg-black'} />}>
        <GreetingStage
          sceneId={topicId}
          preview={Boolean(preview)}
          data={{ recipientName, senderName, message, messages, keywords, music, accent: getTopicById(topicId)?.accent }}
        />
      </Suspense>
    )
  }

  return <BirthdayScreen {...props} />
}

export default TopicGreetingScreen

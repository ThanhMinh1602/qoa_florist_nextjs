import { lazy, Suspense } from 'react'
import BirthdayScreen from './BirthdayScreen'

// three/r3f chỉ tải khi thiệp là ngân hà — thiệp sinh nhật không phải kéo bundle 3D.
const GalaxyOfLoveScreen = lazy(() => import('./GalaxyOfLoveScreen'))

/** Chọn màn thiệp theo chủ đề (giống sinh nhật / ngân hà yêu thương). */
function TopicGreetingScreen({ topicId = 'birthday', ...props }) {
  if (topicId === 'galaxy_love') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-black" />}>
        <GalaxyOfLoveScreen {...props} />
      </Suspense>
    )
  }

  return <BirthdayScreen {...props} />
}

export default TopicGreetingScreen

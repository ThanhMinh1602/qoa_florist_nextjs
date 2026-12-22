import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { isCoarsePointer } from './three-utils'

function useDocumentHidden() {
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)
  useEffect(() => {
    const onChange = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return hidden
}

/**
 * <Canvas> chuẩn cho scene thiệp: dpr theo thiết bị, dừng render khi tab ẩn,
 * nền tối không alpha. Unmount → r3f tự dispose scene graph + forceContextLoss.
 * Mọi prop khác (camera, onCreated, …) truyền thẳng xuống <Canvas>.
 */
function StageCanvas({ preview = false, background = '#000', children, gl, ...rest }) {
  const hidden = useDocumentHidden()
  const coarse = isCoarsePointer()
  const dpr = preview ? [1, 1.25] : coarse ? [1, 1.5] : [1, 2]

  return (
    <Canvas
      dpr={dpr}
      frameloop={hidden ? 'never' : 'always'}
      gl={{ antialias: !coarse, alpha: false, powerPreference: 'high-performance', ...gl }}
      style={{ position: 'absolute', inset: 0, background }}
      {...rest}
    >
      <color attach="background" args={[background]} />
      {children}
    </Canvas>
  )
}

export default StageCanvas

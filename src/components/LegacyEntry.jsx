'use client'

import dynamic from 'next/dynamic'

const LegacyApplication = dynamic(() => import('../legacy-web/LegacyApplication'), { ssr: false })

export default function LegacyEntry() {
  return <LegacyApplication />
}

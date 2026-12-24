import JsonLd from '../components/JsonLd'
import LegacyEntry from '../components/LegacyEntry'
import { homeMetadata, organizationJsonLd, websiteJsonLd } from '../lib/seo'
import { facebookUrl, getSeoCopy } from '../services/seo'

export async function generateMetadata() {
  return homeMetadata(await getSeoCopy())
}

export default async function HomePage() {
  const copy = await getSeoCopy()
  return (
    <>
      <JsonLd data={organizationJsonLd(copy, { facebookUrl: facebookUrl() })} />
      <JsonLd data={websiteJsonLd(copy)} />
      <LegacyEntry />
    </>
  )
}

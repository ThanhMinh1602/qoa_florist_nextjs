export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/q/', '/api/'] },
  }
}

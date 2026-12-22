import { verifyTokenCurrent } from '../../../../legacy-api/services/authService.js'
import { connectDB } from '../../../../lib/db/mongoose.js'
import { getPartnerAuth } from '../../../../lib/vtp/client.js'

export const runtime = 'nodejs'

export async function GET(request) {
  const auth = request.headers.get('authorization') || ''
  try {
    if (!auth.startsWith('Bearer ')) throw new Error('missing')
    await connectDB()
    await verifyTokenCurrent(auth.slice(7))
  } catch {
    return Response.json({ success: false, message: 'Cần đăng nhập quản trị QOA.' }, { status: 401 })
  }
  try {
    const { expiresAt } = await getPartnerAuth()
    return Response.json({ success: true, tokenOk: true, expiresAt: new Date(expiresAt).toISOString() })
  } catch (error) {
    return Response.json({ success: true, tokenOk: false, message: error.message })
  }
}

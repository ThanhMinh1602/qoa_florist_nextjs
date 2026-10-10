import { apiRequest } from './client'

export async function uploadImagesApi(files, { folder = 'products' } = {}) {
  const uploaded = []
  for (const file of files) {
    if (file.size > 4 * 1024 * 1024) throw new Error('Ảnh vượt 4 MB. Vui lòng nén ảnh trước khi tải lên.')
    const formData = new FormData()
    formData.append('images', file)
    if (folder) formData.append('folder', folder)
    const result = await apiRequest('/uploads/images', { method: 'POST', body: formData })
    uploaded.push(...(result.data || []))
  }
  return { success: true, data: uploaded }
}

export function deleteUploadedImageApi(publicId) {
  return apiRequest('/uploads/images', {
    method: 'DELETE',
    body: JSON.stringify({ publicId }),
  })
}

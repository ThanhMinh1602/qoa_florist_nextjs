/**
 * Chủ đề thiệp QR.
 * - effect: 'particles' (2D canvas) | '3d' (three.js, tải lazy)
 * - accent: màu chủ đạo (thẻ lời chúc, phong bì, nền dự phòng)
 * - thumb: CSS background cho ô chọn chủ đề (TopicPicker)
 * Topic có scene trong features/greeting/stage/sceneRegistry.js chạy qua GreetingStage.
 */
export const TOPICS = [
  {
    id: 'birthday',
    name: 'Sinh nhật',
    description: 'Thiệp chúc mừng sinh nhật ấm áp, kèm hiệu ứng confetti.',
    icon: 'cake',
    available: true,
    effect: 'particles',
    accent: '#f59e0b',
    thumb: 'radial-gradient(circle at 30% 25%, #fde68a 0 6%, transparent 7%), radial-gradient(circle at 70% 60%, #f9a8d4 0 5%, transparent 6%), linear-gradient(150deg, #7c2d12, #f59e0b 55%, #fcd34d)',
  },
  {
    id: 'galaxy_love',
    name: 'Ngân hà yêu thương',
    description: 'Ngân hà 3D hồng phát sáng — trái tim particle giữa vũ trụ tình yêu.',
    icon: 'auto_awesome',
    available: true,
    effect: '3d',
    accent: '#ff6eb4',
    thumb: 'radial-gradient(ellipse at 50% 50%, #fff 0 4%, #ff6eb4 12%, transparent 45%), conic-gradient(from 40deg, #12031c, #5b1048, #12031c, #3b0a3a, #12031c)',
  },
  {
    id: 'rose_bloom',
    name: 'Hoa hồng nở',
    description: 'Một đoá hồng 3D hé nở từ nụ, sương lấp lánh, tên người nhận hiện từ ánh sáng.',
    icon: 'local_florist',
    available: true,
    effect: '3d',
    accent: '#e11d48',
    thumb: 'radial-gradient(circle at 50% 42%, #fb7185 0 10%, #be123c 22%, transparent 42%), radial-gradient(ellipse at 50% 100%, #3f0a1c, transparent 70%), linear-gradient(180deg, #14040a, #2a0712)',
  },
  {
    id: 'petal_rain',
    name: 'Mưa cánh hoa',
    description: 'Hàng nghìn cánh hoa bay trong gió, xoáy lại thành trái tim rồi thành tên người nhận.',
    icon: 'filter_vintage',
    available: true,
    effect: '3d',
    accent: '#f472b6',
    thumb: 'radial-gradient(circle at 20% 30%, #fbcfe8 0 4%, transparent 5%), radial-gradient(circle at 65% 20%, #fda4af 0 3%, transparent 4%), radial-gradient(circle at 75% 70%, #fef3c7 0 5%, transparent 6%), radial-gradient(circle at 35% 75%, #f9a8d4 0 3.5%, transparent 4.5%), linear-gradient(160deg, #3b0d1f, #9d174d 60%, #f59e0b)',
  },
  {
    id: 'starry_sky',
    name: 'Bầu trời sao',
    description: 'Trời đêm lấp lánh, các vì sao nối thành chòm sao mang tên người nhận.',
    icon: 'nights_stay',
    available: true,
    effect: '3d',
    accent: '#93c5fd',
    thumb: 'radial-gradient(circle at 25% 30%, #fff 0 1.5%, transparent 2.5%), radial-gradient(circle at 70% 25%, #fff 0 1%, transparent 2%), radial-gradient(circle at 55% 60%, #dbeafe 0 1.5%, transparent 2.5%), linear-gradient(120deg, transparent 40%, rgba(167,139,250,0.35) 50%, transparent 60%), linear-gradient(180deg, #020617, #0b1a3a 70%, #312e81)',
  },
  {
    id: 'fireworks',
    name: 'Pháo hoa',
    description: 'Pháo hoa rực rỡ bung nở trên bầu trời đêm.',
    icon: 'celebration',
    available: true,
    effect: '3d',
    accent: '#fbbf24',
    thumb: 'radial-gradient(circle at 35% 35%, #fde047 0 3%, #f97316 9%, transparent 24%), radial-gradient(circle at 70% 55%, #f0abfc 0 2%, #a855f7 8%, transparent 20%), linear-gradient(180deg, #0a0618, #1e1b4b)',
  },
  {
    id: 'lanterns',
    name: 'Đèn lồng ước nguyện',
    description: 'Những chiếc đèn lồng ấm áp bay lên mang theo lời ước.',
    icon: 'emoji_objects',
    available: true,
    effect: '3d',
    accent: '#fb923c',
    thumb: 'radial-gradient(ellipse at 40% 45%, #fed7aa 0 4%, #f97316 9%, transparent 20%), radial-gradient(ellipse at 68% 28%, #fdba74 0 3%, #ea580c 6%, transparent 14%), linear-gradient(180deg, #0f0a1f, #3b1d2e 70%, #7c2d12)',
  },
  {
    id: 'giftbox',
    name: 'Hộp quà bất ngờ',
    description: 'Hộp quà mở nắp, bung ra lời chúc và điều bất ngờ.',
    icon: 'redeem',
    available: true,
    effect: '3d',
    accent: '#a78bfa',
    thumb: 'linear-gradient(90deg, transparent 44%, #fde68a 44% 56%, transparent 56%), radial-gradient(circle at 50% 30%, #f5d0fe, transparent 40%), linear-gradient(160deg, #2e1065, #7c3aed 60%, #c4b5fd)',
  },
  {
    id: 'cake',
    name: 'Bánh kem thổi nến',
    description: 'Bánh kem 3D với nến lung linh — thổi nến và ước một điều.',
    icon: 'bakery_dining',
    available: true,
    effect: '3d',
    accent: '#f9a8d4',
    thumb: 'radial-gradient(ellipse at 50% 22%, #fef9c3 0 3%, #fb923c 6%, transparent 14%), radial-gradient(ellipse at 50% 70%, #fbcfe8 0 22%, transparent 23%), linear-gradient(180deg, #1f0a1a, #500724)',
  },
  {
    id: 'valentine',
    name: 'Valentine',
    description: 'Gửi lời yêu thương ngọt ngào trong ngày Valentine.',
    icon: 'favorite',
    available: false,
  },
  {
    id: 'graduation',
    name: 'Tốt nghiệp',
    description: 'Chúc mừng thành tích và chặng đường mới phía trước.',
    icon: 'school',
    available: false,
  },
  {
    id: 'anniversary',
    name: 'Kỷ niệm',
    description: 'Đánh dấu những cột mốc đáng nhớ bên nhau.',
    icon: 'local_florist',
    available: false,
  },
]

export function getTopicById(topicId) {
  return TOPICS.find((topic) => topic.id === topicId)
}

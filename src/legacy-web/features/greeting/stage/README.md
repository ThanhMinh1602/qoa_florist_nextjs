# Greeting stage — hợp đồng scene 3D

`GreetingStage` lo phần chung của mọi thiệp 3D; mỗi scene chỉ lo hiệu ứng.

```
TopicGreetingScreen ─lazy→ GreetingStage ─lazy→ scenes/<id>/Scene.jsx
                           (phong bì, nhạc, thẻ lời chúc, replay, fallback 2D)
```

## Scene

File `scenes/<id>/Scene.jsx`, `export default function Scene({ data, started, preview, reducedMotion, onReveal })`.

| prop | ý nghĩa |
|---|---|
| `data` | `{ recipientName, senderName, message, messages: string[], keywords: string[], music, accent, occasion }` — chuỗi đã trim, mảng đã lọc rỗng (messages ≤ 10, keywords ≤ 6). `accent` là màu hex của hiệu ứng. Object ổn định (chỉ đổi khi nội dung đổi). |
| `data.occasion` | `{ id, name, headline } \| null` — dịp tặng (`sinh_nhat`, `tet`, `tot_nghiep`…, xem `constants/occasions.js`). `headline` = "Tiêu đề lớn" chủ shop nhập (gợi ý sẵn theo dịp, vd "Chúc mừng năm mới"); **có thể rỗng** (thiệp cũ / chủ shop xoá) → scene dùng chữ mặc định của mình hoặc không hiện. Stage đã hiện `headline` ở đầu thẻ lời chúc; scene chỉ cần dùng nếu muốn đưa chữ vào cảnh 3D (vd cake). |
| `started` | `false` khi phong bì đang hiện (scene đã mount phía sau, hãy chạy trạng thái chờ nhẹ nhàng). Chuyển `true` sau khi người xem chạm → chạy chuỗi reveal. Preview: `true` ngay. |
| `preview` | Trong khung xem trước admin/khách (≈320×680). Giảm số particle, không cần tương tác. Không có nhạc. |
| `reducedMotion` | `prefers-reduced-motion`: bỏ camera bay/rung, rút ngắn chuỗi, ưu tiên fade. Vẫn phải gọi `onReveal`. |
| `onReveal()` | Gọi **một lần** khi khoảnh khắc chính xong (tên hiện rõ…). Stage sẽ hiện thẻ lời chúc. Không gọi thì stage tự hiện sau 14 s. |

Quy tắc:

- Render một `<StageCanvas preview={preview} camera={...} background="#…">` (từ `stage/StageCanvas.jsx`) phủ toàn khung. Nó đặt dpr (preview `[1,1.25]`, cảm ứng `[1,1.5]`, desktop `[1,2]`), dừng frameloop khi tab ẩn, nền không alpha. Có thể thêm DOM overlay cạnh canvas (absolute) nếu cần.
- **Thời gian**: dùng `useTimeline(started)` (three-utils) → `clock.t` (giây từ lúc started, delta đã kẹp ≤ 1/20 s) và `clock.idle`. Không dùng `state.clock.elapsedTime` — r3f reset nó về 0 khi frameloop đổi (tab ẩn/hiện).
- **Bố cục**: thẻ lời chúc che ~45% dưới màn hình sau reveal → đặt khoảnh khắc chính (tên, vật thể) trong ~55% phía trên. Màn hình chủ yếu là điện thoại dọc; tính bề rộng theo `viewport.width` (useThree) đừng hard-code.
- **Dispose**: object khai báo bằng JSX (`<mesh><boxGeometry/></mesh>`) r3f tự dispose khi unmount. Geometry/material/texture tạo tay (`new THREE.X()` rồi truyền prop) phải bọc `useDisposable(() => …, deps)`. Không giữ object three ở module scope (trừ Color/Vector hằng). Unmount `<Canvas>` (replay = remount theo `key`) thì r3f gọi `forceContextLoss`.
- **Hiệu năng mobile**: dùng `budget({ desktop, mobile, preview }, preview)` cho số lượng; ưu tiên `InstancedMesh`/`Points`; cập nhật buffer trong `useFrame` (không setState mỗi frame). Bloom: `EffectComposer multisampling={0}` + `Bloom mipmapBlur`, `luminanceThreshold` cao.
- **Không** phát nhạc, không tự hiện lời chúc, không import gì từ trang admin. Lỗi trong scene → stage tự chuyển nền 2D. Âm thanh hiệu ứng thì được — **chỉ** qua `useSfx()` (mục dưới), không tự tạo `AudioContext`/`<audio>`.
- Chữ tiếng Việt: `useTextPoints(name, { count, width })` chờ font Dancing Script rồi lấy mẫu điểm trên nét chữ (có dấu).

## Âm thanh hiệu ứng (`stage/sfx.js`)

Tổng hợp 100% bằng Web Audio API (không file âm thanh). Stage bọc scene trong `<SfxProvider>`, gọi `unlockSfx()` ở cú chạm mở phong bì, tự phát `paper_flap` + `magic` lúc mở phong bì và `reveal` ngay khi scene gọi `onReveal` — **scene không phát `reveal`**. Nút "Âm thanh hiệu ứng" (loa, cạnh nút nhạc) nhớ theo từng thiệp trong localStorage, mặc định bật. Preview: im lặng.

```js
import { useSfx, useSfxLoop } from '../../stage/sfx'
const sfx = useSfx() // dùng được cả trong component con của <Canvas> (r3f bridge context)
sfx.play('firework_burst', { volume: 0.8, pan: x / (viewport.width / 2), rate: 1, delay: 0 })
useSfxLoop('wind', started, { volume: 0.5 }) // tự dừng (fade 0.3 s) khi inactive / unmount / người xem tắt âm
const stop = sfx.loop('chalk') // loop thủ công → nhớ gọi stop()
```

- `play(name, { volume=1, pan=0 (-1..1), rate=1 (cao độ), delay=0 (giây) })`, `loop(name, opts) → stop()`, `setMasterVolume(0..1)`, `enabled`. Mọi lời gọi là **no-op an toàn** khi: preview, người xem tắt, chưa có cú chạm, tab ẩn, trình duyệt không có AudioContext → không cần tự kiểm tra.
- Engine có sẵn: 1 AudioContext dùng chung → master → DynamicsCompressor; tự lùi SFX xuống dưới nhạc nền khi nhạc bật; tối đa 24 voice; rate-limit theo tên (vd `pop` ≥ 30 ms/lần, `crackle` ≥ 150 ms, tối đa vài voice cùng tên). Mỗi lần phát có ngẫu nhiên nhẹ (cao độ/âm sắc) nên lặp không nhàm.
- **Gọi theo sự kiện, không theo particle/frame**: một vụ nổ = một `play`, không phải 150 lần cho 150 tia. Trong `useFrame` dùng cờ "đã phát" (`sim.popped`, `done.current[key]`) để mỗi mốc chỉ phát một lần. Hàng trăm sự kiện nhỏ (nối nét chòm sao) → tự giãn ≥ 0.1 s (xem `starry_sky`).
- **Mức âm**: âm nền (loop) `0.3–0.6`; sự kiện phụ / lặp nhiều `0.3–0.6`; khoảnh khắc chính `0.7–1`. Pháo xa / vật ở xa: hạ `volume` (với `firework_burst` volume thấp còn làm tiếng tối hơn). `pan` theo vị trí x trên màn hình, nhân ~0.7–0.8 để không lệch hẳn một bên.
- Tên lạ → console.warn một lần, không lỗi. `node --test tests/` kiểm danh sách tên dưới đây.

| tên | loại | dùng khi |
|---|---|---|
| `whoosh` | one-shot | gió giật, vật bay vụt qua, sao băng (volume thấp + rate cao = sao băng nhỏ) |
| `pop` | one-shot | bật nhỏ: confetti bung, bong bóng xà phòng, nút bật |
| `sparkle` | one-shot | lấp lánh kính cao: sương, bụi sáng, tên kết hạt |
| `chime` | one-shot | một nốt chuông trong: sao/keyword hiện, mốc nhỏ |
| `bell` | one-shot | chuông ống trầm êm: chuông nhà thờ, chuông chùa, lễ cưới |
| `firework_launch` | one-shot | pháo rời mặt đất (tiếng huýt lên + xì) |
| `firework_burst` | one-shot | pháo nổ (boom + noise); volume = khoảng cách |
| `crackle` | one-shot | đuôi lách tách sau khi nổ (delay ~0.4 s) |
| `firecracker` | one-shot | chuỗi pháo tép (Tết) |
| `wind` | **loop** | gió nền nhẹ |
| `rain` | **loop** | mưa nền + giọt tí tách |
| `rain_stop` | one-shot | mưa tạnh (gọi khi dừng loop `rain`) |
| `thunder_soft` | one-shot | sấm xa, êm |
| `water_lap` | **loop** | mặt hồ vỗ nhẹ |
| `paper_flap` | one-shot | giấy phấp phới: phong bì, hạc giấy vỗ cánh |
| `chalk` | one-shot + **loop** | phấn rít — one-shot cho nét ngắn, loop khi đang viết |
| `unroll` | one-shot | trải cuộn giấy/bằng |
| `ribbon` | one-shot | ruy băng lụa tuột |
| `lid_pop` | one-shot | bật nắp (thunk + hơi) |
| `candle_blow` | one-shot | hơi thổi nến |
| `flame_out` | one-shot | một ngọn lửa tắt (mỗi nến một lần, pan theo vị trí) |
| `cheer` | one-shot | fanfare trưởng sáng (thay tiếng đám đông) — khoảnh khắc ăn mừng, ≤ 1 lần/scene |
| `heartbeat` | one-shot | nhịp tim (lub-dub) |
| `bloom` | one-shot | pad ấm phồng lên: hoa nở, ánh sáng lan |
| `snow_chime` | one-shot | nốt lanh canh nhỏ: tuyết rơi, nối nét chòm sao |
| `lantern_whoosh` | one-shot | đèn lồng/đèn trời bay lên (gió ấm) |
| `balloon_pop` | one-shot | bóng bay nổ |
| `balloon_rub` | one-shot | bóng cọ "kít" (rất khẽ) |
| `coin` | one-shot | lì xì / đồng xu leng keng |
| `magic` | one-shot | arpeggio lấp lánh: phép thuật, vật hiện ra |
| `reveal` | one-shot | hợp âm trưởng ấm — **stage tự phát khi onReveal**, scene đừng gọi |

## Helpers (`stage/three-utils.js`)

`clamp01, lerp, smoothstep, progress(t,start,dur), easeOutCubic, easeInOutCubic, easeOutBack, easeInOutSine, hashString, seededRandom(seed), isCoarsePointer, budget, useTimeline, useDisposable, makeGlowTexture, makePetalGeometry, sampleTextPoints, useTextPoints, heartOutlinePoints`.

## Dịp → hiệu ứng

Thiệp có `topicId` = **dịp** và `effectId` = **hiệu ứng** (id scene). Mỗi dịp có ≥ 2 hiệu ứng (Tình yêu ~14); một hiệu ứng dùng được cho nhiều dịp.
Thiệp cũ không có `effectId`, `topicId` là id hiệu ứng cũ → `resolveCardTheme()` (`constants/occasions.js`, map `LEGACY_TOPICS`) suy ra dịp + hiệu ứng, `headline` rỗng → hiển thị y như trước. `birthday` cũ = hiệu ứng `birthday_particles` (BirthdayScreen 2D); `galaxy_love` chạy GalaxyOfLoveScreen, không qua stage.

## Màn mở thiệp + kiểu thẻ lời chúc (theo hiệu ứng)

Mỗi hiệu ứng `renderer: 'stage'` khai báo `intro` và `cardStyle` trong `constants/effects.js` → `TopicGreetingScreen` truyền vào `GreetingStage`:

- `intro`: `envelope` (phong bì), `glow` (quả cầu sáng đập nhịp, chạm thì loá ra), `curtain` (rèm nhung kéo sang hai bên), `polaroid` (ảnh hiện dần), `none` (không che — scene chạy trạng thái chờ phía sau, chạm đâu cũng mở; hợp với scene tự có màn mở như `love_letter`). Âm thanh lúc chạm tuỳ intro (`INTRO_SFX`).
- `cardStyle`: `glass` (kính mờ), `paper` (giấy viết thư, lời chúc bằng chữ viết tay), `neon`, `ticket` (vé/bưu thiếp khía hai bên), `minimal` (chỉ chữ trên cảnh, quầng tối mềm).
- Các hiệu ứng trong **cùng một dịp** không được trùng cả cặp `intro + cardStyle` (test `cardTopics`). Thêm hiệu ứng → chọn cặp chưa dùng trong các dịp của nó.
- Preview không hiện intro; reduced-motion: intro chỉ fade.

## Thêm scene mới (5 bước)

1. Tạo `scenes/<id>/Scene.jsx` theo hợp đồng trên.
2. Thêm `<id>: lazy(() => import('../scenes/<id>/Scene.jsx'))` vào `stage/sceneRegistry.js` — **chỉ sau khi file đã tồn tại** (dev server resolve import ngay, thiếu file là vỡ build).
3. Thêm hiệu ứng `{ id, name, description, icon, renderer: 'stage', intro, cardStyle, accent, thumb }` vào `constants/effects.js`, rồi thêm `<id>` vào `effects` của các dịp phù hợp trong `constants/occasions.js`.
4. Thêm `<id>: sceneForm(...)` vào `TOPIC_QR_FORMS` (`constants/topicQrForms.js`) — thêm field `keywords` nếu scene dùng `data.keywords`; scene hiện tên người gửi cạnh tên người nhận (red_string, love_lock, infinity_ribbon) thì truyền `senderLabel: PAIR_SENDER`.
5. Thêm `<id>` vào đúng dịp trong `OCCASION_EFFECTS` ở `src/legacy-api/utils/cardPayload.js` (backend whitelist) — `node --test tests/` kiểm tra các danh sách khớp nhau.

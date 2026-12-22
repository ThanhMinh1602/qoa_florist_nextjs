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
| `data` | `{ recipientName, senderName, message, messages: string[], keywords: string[], music, accent }` — chuỗi đã trim, mảng đã lọc rỗng (messages ≤ 10, keywords ≤ 6). `accent` là màu hex của topic. Object ổn định (chỉ đổi khi nội dung đổi). |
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
- **Không** phát nhạc, không tự hiện lời chúc, không import gì từ trang admin. Lỗi trong scene → stage tự chuyển nền 2D.
- Chữ tiếng Việt: `useTextPoints(name, { count, width })` chờ font Dancing Script rồi lấy mẫu điểm trên nét chữ (có dấu).

## Helpers (`stage/three-utils.js`)

`clamp01, lerp, smoothstep, progress(t,start,dur), easeOutCubic, easeInOutCubic, easeOutBack, easeInOutSine, hashString, seededRandom(seed), isCoarsePointer, budget, useTimeline, useDisposable, makeGlowTexture, makePetalGeometry, sampleTextPoints, useTextPoints, heartOutlinePoints`.

## Thêm scene mới (5 bước)

1. Tạo `scenes/<id>/Scene.jsx` theo hợp đồng trên.
2. Thêm `<id>: lazy(() => import('../scenes/<id>/Scene.jsx'))` vào `stage/sceneRegistry.js`.
3. Thêm topic `{ id, name, description, icon, available: true, effect: '3d', accent, thumb }` vào `constants/topics.js`.
4. Thêm `<id>: sceneForm(...)` vào `TOPIC_QR_FORMS` (`constants/topicQrForms.js`).
5. Thêm `<id>` vào `SCENE_TOPIC_IDS` trong `src/legacy-api/utils/cardPayload.js` (backend validate) — `node --test tests/` kiểm tra 3 danh sách khớp nhau.

# QOA Florist Next.js — kiến trúc App Router đích

Tài liệu này mô tả kiến trúc đích sau khi bỏ lớp tương thích trong `server.mjs`. Xem `README.md` để biết cấu trúc đang chạy. Dự án dùng Next.js App Router, Tailwind CSS 4 và MongoDB/Mongoose.

## Chạy thử

1. `npm install`
2. Sao chép `.env.example` thành `.env.local` và điền `MONGODB_URI` của **database phát triển**.
3. `npm run dev`
4. Mở `/shop` để xem danh sách hoa; mở `/api/products/catalog?page=1&limit=12` để xem JSON.

Không chạy seed của API cũ vào database production. Trang `/shop` hiện dùng UI React Router cũ; ví dụ Server Component nằm tại `/demo/catalog`.

## Cấu trúc đích

```text
qoa_florist_nextjs/
  public/                         # Ảnh, SVG, âm thanh tĩnh từ Vite public
  src/
    app/
      layout.jsx                   # HTML chung, global CSS, providers client
      globals.css                  # Tailwind 4 + token giao diện hiện tại
      (store)/                     # Route group, không xuất hiện trong URL
        page.jsx                   # Trang chủ hiện tại
        shop/page.jsx              # Catalog, Server Component
        shop/product/[id]/page.jsx
        shop/card/page.jsx
        q/[uuid]/page.jsx
      (admin)/
        admin/layout.jsx           # Kiểm tra session trên server
        admin/page.jsx
        admin/products/page.jsx
        admin/orders/[orderId]/page.jsx
      api/
        products/catalog/route.js  # GET công khai
        products/catalog/[id]/route.js
        products/route.js          # GET/POST quản trị
        products/[id]/route.js     # GET/PATCH/DELETE quản trị
        auth/.../route.js
        uploads/route.js
        google-calendar/.../route.js
    components/
      catalog/                     # Card, bộ lọc, load more
      common/                      # Header, footer, image
      providers/                   # Auth, dialog, SWR client providers
    features/
      shop/                        # UI tương tác: 'use client'
      admin/                       # Form, biểu đồ, modal
      greeting/                    # 3D, Lottie, audio tải ở client
    lib/
      db/mongoose.js               # Server-only Mongo connection
      auth/                        # Session/cookie, phân quyền
      cloudinary/                  # Cấu hình upload server-only
    models/                        # Mongoose schemas
    services/                      # Nghiệp vụ, truy vấn dùng chung cho page và API
    hooks/                         # SWR và hooks phía client
    utils/                         # Hàm thuần; tách hàm có browser API
```

## Ánh xạ migration

| Express / Vite hiện tại | Next.js đích |
| --- | --- |
| `src/routes/products.js` `GET /catalog` | `src/app/api/products/catalog/route.js` `GET` |
| `src/routes/products.js` `GET /catalog/:id` | `src/app/api/products/catalog/[id]/route.js` `GET` |
| `src/routes/products.js` CRUD quản trị | `src/app/api/products/route.js` và `[id]/route.js`; kiểm tra auth ở từng handler/service |
| `req.query`, `req.params`, `req.body` | `request.nextUrl.searchParams`/`new URL(request.url)`, `context.params`, `await request.json()` |
| `res.status(201).json(data)`, `next(error)` | `Response.json(data, { status: 201 })`, `try/catch` và lỗi chuẩn hóa |
| `src/App.jsx` React Router | File `page.jsx`, `layout.jsx`, `loading.jsx`, `error.jsx` theo URL |
| `<Link to>`, `useNavigate`, `useSearchParams` | `next/link`, `useRouter`, `useSearchParams` từ `next/navigation` |
| `VITE_API_URL` + Vite proxy | Same-origin `/api`; Server Component gọi `services/` trực tiếp |
| `VITE_*` | `NEXT_PUBLIC_*` chỉ cho biến thực sự cần công khai; secret giữ ở server |

## Thứ tự triển khai tiếp

1. Chuyển các route còn lại và service, giữ đúng JSON contract của frontend (`success`, `data`, `pagination`). Catalog công khai đã có Route Handler cho danh sách và chi tiết, gồm bộ lọc, category, sort và phân trang.
2. Chuyển giao diện shop cùng global CSS, ảnh và fonts. Giữ nguyên class Tailwind; đặt `'use client'` ở các component dùng state, effect, event handler, SWR, Context hoặc browser API. Đổi React Router sang Next navigation.
3. Chuyển auth sang session cookie `HttpOnly`, kiểm tra quyền trong mọi API write và trang admin. Không dựa riêng vào `ProtectedRoute` client hay localStorage token cũ.
4. Chuyển nghiệp vụ đơn hàng, thanh toán, upload Cloudinary, Google Calendar và seed/migration thành script riêng. Cập nhật OAuth callback về domain Next.js.
5. Socket.IO hiện gắn vào `createServer(app)` trong Express. Chọn hạ tầng realtime riêng hoặc dịch vụ managed trước khi bỏ Express; Route Handler không thay thế trực tiếp máy chủ socket dài hạn.
6. So sánh từng trang ở desktop/mobile, đường dẫn cũ, dữ liệu API và luồng đặt hàng/quản trị; chỉ chuyển traffic sau khi kiểm tra xong.

## Lưu ý mẫu

- API công khai và page cùng gọi `getPublicCatalog`, nên không lặp logic và không tạo HTTP request nội bộ.
- Projection trả về chỉ có trường công khai; giá vốn, chi phí và lợi nhuận không được gửi cho khách.
- Route dùng Node runtime vì Mongoose cần Node; phải deploy Next.js ở môi trường có server, không dùng static export/Firebase Hosting tĩnh hiện tại.

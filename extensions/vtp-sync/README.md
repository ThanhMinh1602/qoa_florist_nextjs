# QOA VTP Sync (Chrome extension)

Đồng bộ trạng thái vận đơn Viettel Post về web QOA khi đang mở **viettelpost.vn → Quản lý vận đơn** (không cần webhook/Partner).

- Chỉ đọc danh sách đơn mà trang VTP đã tải; lấy mã vận đơn, mã trạng thái, COD, cước, trạng thái đối soát COD. Không lấy tên/SĐT/địa chỉ người nhận, không đọc token hay cookie VTP, không tự gọi API VTP.
- Gửi duy nhất tới URL QOA đã cấu hình, xác thực bằng header `x-qoa-extension-key`.
- Server áp dụng như webhook: trạng thái chỉ đi tới, tự điền ship thực tế nếu trống, báo lệch COD; mở trang nhiều lần không ghi trùng.
- Dựa vào API nội bộ của trang VTP (`LIST_ORDER`); VTP đổi cấu trúc thì cần sửa `page-hook.js`.

## Cài đặt
1. Server: đặt `QOA_EXTENSION_KEY` (chuỗi ngẫu nhiên dài, vd `openssl rand -hex 32`).
2. Chrome → `chrome://extensions` → bật Developer mode → **Load unpacked** → chọn thư mục `extensions/vtp-sync`.
3. Mở Cài đặt của extension: nhập URL web QOA và khoá ở bước 1, bấm Lưu (Chrome hỏi quyền gửi tới domain đó).
4. Mở viettelpost.vn → Quản lý vận đơn, chọn khoảng ngày + 100 đơn/trang. Biểu tượng extension hiện số đơn vừa cập nhật.

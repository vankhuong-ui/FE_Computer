# FE_Computer — HK COMPUTER

Giao diện storefront và quản trị viết bằng HTML5, CSS design tokens và Vanilla ES Modules, không cần bundler. Storefront vận hành theo mô hình **một showroom chính tại 123 Thái Hà, Hà Nội**, đồng bộ trực tiếp với Backend Spring Boot.

## Cấu trúc chính

- `assets/js/config.js` — URL API, thông tin showroom chính, route sạch `/san-pham/:slug` và tương thích local.
- `assets/js/api.js`, `auth.js`, `cart.js`, `utils.js` — HTTP client tự động làm mới Access Token qua HttpOnly Refresh Cookie, quản lý phiên OAuth2/JWT, giỏ hàng và tiện ích dùng chung.
- `assets/js/home.js`, `product-compare.js`, `product-share.js`, `home-repair.js` — catalog phân trang từ Backend, so sánh sản phẩm, chia sẻ liên kết và đặt lịch sửa chữa nhanh.
- `assets/js/notification-bell.js` — chuông thông báo thời gian thực kết hợp tín hiệu STOMP WebSocket và REST API bảo vệ bằng JWT.
- `assets/js/chat-widget.js` — giao diện chatbot tư vấn, câu hỏi gợi ý, lọc XSS và whitelist liên kết nội bộ.
- `assets/js/address-map-picker.js` — chọn ghim giao hàng, tìm địa chỉ và lấy vị trí hiện tại bằng Leaflet/OpenStreetMap.
- `assets/js/review-moderation.js` — kiểm tra nội dung đánh giá phía client đồng bộ quy tắc với `ReviewModerationGuard` phía Backend.
- `assets/js/admin-layout.js` — khung điều hướng quản trị responsive.
- Các trang HTML cấp gốc — trang chủ, chi tiết sản phẩm, giỏ hàng, thanh toán, đơn hàng, hồ sơ, bảo hành và khu vực quản trị.

## Phát triển và kiểm thử

Yêu cầu Node.js 20 trở lên. Chạy bộ kiểm thử tự động (15 tests):

```powershell
npm test
```

Bộ test kiểm tra cú pháp JavaScript của toàn bộ module và inline `<script type="module">`, độ chính xác của đường dẫn import cục bộ, quy tắc loại bỏ tham chiếu đa chi nhánh cũ trên giao diện, cùng các bài test đơn vị cho format giá, kiểm duyệt đánh giá, chia sẻ liên kết, thông báo và bảo mật markdown chatbot.

Để mở giao diện tĩnh tại máy cá nhân:

```powershell
python -m http.server 5500
```

## Quản trị, Thanh toán thời gian thực & Bản đồ

- Khung quản trị tự động chuyển sidebar thành drawer trên màn hình nhỏ (`<= 960px`); bộ lọc đơn hàng, lịch sửa chữa, bảo hành và tồn kho truy vấn phân trang trực tiếp từ API Backend; hỗ trợ nhập/xuất sản phẩm và xuất danh sách đơn hàng ra tệp Excel (`.xlsx`).
- Khi thanh toán VietQR (SePay), `order.html` lắng nghe tín hiệu trên `/topic/payment/{orderId}` (kèm cơ chế polling dự phòng) và xác thực lại trạng thái đơn qua API có gắn JWT trước khi xác nhận hoàn tất.
- Bản đồ chọn địa chỉ giao hàng sử dụng tile OpenStreetMap và dịch vụ tìm kiếm Photon; tọa độ vĩ độ/kinh độ chỉ được gửi lưu khi người dùng xác nhận ghim trên bản đồ. Xem thêm chi tiết kiến trúc và CSDL tại [tài liệu kỹ thuật Backend](../BE_Computer/doc/README.md).

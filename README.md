# FE_Computer — HK COMPUTER

Giao diện storefront và quản trị viết bằng HTML, CSS design tokens và Vanilla ES Modules, không cần bundler. Storefront dùng mô hình **một showroom tại 123 Thái Hà và một kho thống nhất**.

## Cấu trúc chính

- `assets/js/config.js` — URL API, thông tin showroom và đường dẫn sản phẩm.
- `assets/js/api.js`, `auth.js`, `cart.js`, `utils.js` — HTTP client, xác thực, giỏ hàng và tiện ích dùng chung.
- `assets/js/home.js`, `product-compare.js`, `home-repair.js` — catalog, so sánh sản phẩm và lịch sửa chữa.
- `assets/js/chat-widget.js` — giao diện chatbot, câu hỏi gợi ý, lọc nội dung hiển thị và giới hạn liên kết nội bộ.
- `assets/js/address-map-picker.js` — chọn ghim giao hàng, tìm địa chỉ và lấy vị trí hiện tại bằng Leaflet/OpenStreetMap.
- `assets/js/admin-layout.js` — khung điều hướng quản trị.
- Các trang HTML cấp gốc — trang chủ, chi tiết sản phẩm, giỏ hàng, checkout, đơn hàng, hồ sơ, bảo hành và quản trị.

Không còn `branch-store.js` hoặc `location-modal.js`; checkout và catalog không gửi lựa chọn chi nhánh hay tỉnh/thành tồn kho.

## Phát triển và kiểm thử

Yêu cầu Node.js 20 trở lên. Không cần cài package bổ sung để chạy bộ test:

```powershell
npm test
```

Test kiểm tra cú pháp JavaScript trong module/inline script, import cục bộ còn tồn tại, các liên kết/tên module cũ bị loại bỏ, cùng một số hàm nghiệp vụ độc lập.

Để chạy trang tĩnh khi backend không chạy, mở terminal tại thư mục này:

```powershell
python -m http.server 5500
```

Các trang cần API sẽ hiển thị trạng thái không kết nối khi backend không sẵn sàng; đây không phải kiểm thử end-to-end. Chạy `npm test` không thay cho việc xác nhận checkout, tồn kho, thanh toán hoặc dữ liệu trên staging.

## Quản trị và responsive

- Khung admin chuyển sidebar thành drawer ở màn hình rộng tối đa 960px; bảng quản trị có thể cuộn ngang trên màn hình hẹp thay vì chuyển thành thẻ.
- Tìm kiếm và lọc đơn hàng, lịch sửa chữa, bảo hành được gửi tới API có phân trang; kết quả không còn bị giới hạn ở 200 đơn hoặc trang 20 bản ghi đang mở. Thẻ đếm trạng thái sửa chữa/bảo hành ghi rõ phạm vi “trang này”.
- Lỗi tải dashboard và metadata danh mục/thương hiệu/sản phẩm có thông báo và nút thử lại; thao tác phụ thuộc metadata chưa tải sẽ bị chặn. API tài khoản cũng ngăn tự vô hiệu hóa admin và vô hiệu hóa admin cuối.
- Chưa có tài khoản admin/backend staging để chạy luồng dữ liệu thật; responsive mobile cần được xác nhận trực tiếp ở viewport 360–430px. Các giới hạn còn lại và điều kiện staging được ghi trong [kế hoạch tiến độ](../ke-hoach-tien-do/ke-hoach-va-tien-do.md).

Bản đồ dùng tile OpenStreetMap và dịch vụ Photon để tìm địa chỉ; tọa độ chỉ được lưu khi người dùng chọn ghim, và cần có mạng để tải bản đồ/tra cứu.

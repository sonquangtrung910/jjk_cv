# Ấn Giới · Jujutsun Kaisen Computer Vision

Dùng cử chỉ tay trước webcam để mở hai lãnh địa và thi triển ba thuật thức. Ứng dụng chạy ngay trên máy, hỗ trợ Windows và macOS.

![Lãnh địa Vô Hạn với nền vũ trụ xanh](docs/vo-han.png)

**Thử nhanh không cần camera** — Nhấn **4** để mở Vô Hạn, **5** để tụ cầu, di chuột để ngắm rồi nhấn **Space** để bắn. Nhấn **1** để chuyển sang Song Cực và thử lại.

## Mở ứng dụng

- **Bản đóng gói** — Nhấp đúp `An-Gioi.exe` trên Windows x64 hoặc `An-Gioi.app` trên Mac dùng Apple Silicon. Bản này đã chứa tài nguyên cần thiết, không cần cài Python.
- **Từ mã nguồn** — Cài Python 3.9 trở lên, tải hoặc sao chép toàn bộ repo và mở thư mục gốc. Nhấp đúp `An-Gioi.cmd` trên Windows hoặc `An-Gioi.command` trên macOS. Cũng có thể chạy `python3 server.py --open` trong Terminal hoặc `py -3 server.py --open` trong PowerShell. Giữ cửa sổ lệnh mở khi chơi, nhấn **Ctrl+C** để dừng máy chủ.

Dùng Chrome hoặc Edge. Nếu trình duyệt chưa tự mở, truy cập địa chỉ in trong cửa sổ lệnh, thường là [127.0.0.1:8765](http://127.0.0.1:8765/). Chọn **Bật camera** và cấp quyền. Giữ cổ tay và các đầu ngón trong khung hình, để ánh sáng chiếu từ phía trước.

## Mở lãnh địa

| Phím | Lãnh địa | Cách kết ấn |
|---|---|---|
| **1** | **V1 · Song Cực** | Đan nhẹ hai tay trước ngực, chụm hai ngón trỏ hướng lên. Giữ 0,65 giây đến khi viền điện đỏ và xanh xuất hiện. |
| **4** | **V2 · Vô Hạn** | Chỉ giơ một tay. Dựng ngón trỏ và giữa sát nhau hoặc bắt chéo nhẹ. Gập ngón áp út và út, tách ngón cái khỏi ngón giữa. Giữ yên 0,7 giây. |

Hạ tay sau khi mở. Để đóng, kết lại cùng ấn hoặc nhấn lại phím tương ứng. Nếu đang giữ cầu, bắn hoặc nhấn **X** trước khi đổi ấn bằng tay.

Ở V2, ứng dụng tách người khỏi nền webcam và đặt vũ trụ phía sau. Tắt **Cài đặt → Hiện người trong V2** nếu chỉ muốn thấy vũ trụ và các hiệu ứng.

## Thi triển

| Phím | Thuật thức và động tác | V1 | V2 |
|---|---|---|---|
| **2** | **Hắc Thiểm** · Chạm đầu ngón cái và ngón giữa khoảng 0,15 giây rồi búng nhanh. Đợi nửa giây, đưa tay về phía camera và búng lần nữa để bắn. | Xích Lôi | Lam Lôi |
| **3** | **Kính Trận** · Xòe một lòng bàn tay hướng về camera 0,6 giây. Di chuyển tay để dẫn lá chắn. | Huyền Giáp | Tinh Giáp |
| **5** | **Nhật Thực** · Khum hai tay như ôm bóng trong 0,5 giây. Khi cầu sáng, đẩy nhanh hai tay về phía camera hoặc tách nhanh sang hai bên. | Hắc Nhật | Thiên Quang |

**Chiêu đôi** — Dang hai tay sang hai bên, cách nhau khoảng bốn bề ngang bàn tay. Chạm ngón cái với ngón giữa ở cả hai tay, giữ 0,15 giây rồi búng đồng thời để tạo hai cầu Hắc Thiểm. Búng cả hai lần nữa để bắn. Xòe hai lòng bàn tay giữ 0,6 giây để tạo hai Kính Trận. Khép hai tay lại gần để tụ Nhật Thực khi chưa có cầu.

Khi dùng bàn phím, nhấn **2** hoặc **5** hai lần để tụ rồi bắn. Chiêu bắn có thể làm sáng toàn màn hình. Chọn **Cài đặt → Giảm chớp sáng và chuyển động** để làm dịu hiệu ứng.

## Tập và hiệu chỉnh

Nhấn **T** để xem các khớp tay và thử nhận diện. Điểm % đo độ khớp của **tư thế hiện tại** với mẫu. Cú búng còn cần tốc độ, các ấn cần giữ đủ lâu. Vòng đỏ đánh dấu ngón cần chỉnh. Trái và phải tính theo màn hình.

- Chọn **Lấy mẫu** cho động tác muốn hiệu chỉnh. Búng tay 3 lần, kết ấn V1 hoặc tụ Nhật Thực 2 lần mỗi động tác. Hạ tay giữa các lần. Với V1, tách nhẹ hai cổ tay để camera thấy đủ 42 điểm.
- Chọn **Ấn V2 → Lấy mẫu**. Giữ một tay ở tư thế kết ấn, tách ngón cái khỏi ngón giữa. Hạ tay khỏi hình rồi lặp lại lần hai ở cùng góc. Thử cả búng tay và kết ấn trước khi lưu. Bật **Chặn Kính Trận khi dùng camera** để tránh dựng khiên ngoài ý muốn. Phím **3** vẫn dùng được.
- Chọn **Thử nhận diện** rồi **Lưu và đóng**. Muốn trở về mặc định, chọn **Xóa mẫu này** và lưu lại.

**Phím tắt** — **C** bật/tắt camera · **H** ẩn menu, vẫn giữ chuyển động tay · **V** hiện/ẩn hình camera hoặc người trong V2 · **J** bật/tắt khớp tay · **G** xem hướng dẫn · **F** toàn màn hình · **X** hủy chiêu đang dùng, giữ lãnh địa.

## Quyền riêng tư và hiệu năng

Ứng dụng xử lý hình ảnh trong trình duyệt, không ghi video, không dùng micro và không tải hình lên máy chủ. Trình duyệt chỉ lưu tùy chọn và số đo tổng hợp của mẫu cử chỉ. Dùng cùng hồ sơ trình duyệt, địa chỉ và cổng để nạp lại mẫu. Ẩn hình vẫn cho phép nhận diện. Nhấn **C** để tắt camera.

Chế độ **Tự động** điều chỉnh độ phân giải theo tải. Chọn **Tiết kiệm** để giới hạn hiệu ứng ở 30 khung hình mỗi giây.

## Đóng gói và kiểm thử

Từ thư mục gốc trên macOS có Go, chạy lệnh tương ứng với nền tảng đích.

```sh
# macOS Apple Silicon → output/An-Gioi.app
./build-mac.sh

# Windows x64 → output/An-Gioi.exe
mkdir -p output
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-H=windowsgui -s -w" -o output/An-Gioi.exe portable.go launch_windows.go
```

Chạy kiểm thử bằng Node.js 20 trở lên. Ba bài thử trình duyệt cần Playwright, Chrome và máy chủ `server.py` đang chạy. Đổi `PORT` nếu cần.

```sh
node --test tests/*.test.mjs
PORT=8765 node tests/browser.cjs
PORT=8765 node tests/calibration.cjs
PORT=8765 node tests/void.cjs
```

[Xem nguồn cảm hứng, công nghệ và giấy phép](NGUON.md)

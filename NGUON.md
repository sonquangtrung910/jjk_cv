# Ấn Giới · Nguồn cảm hứng và công nghệ

## Cảm hứng từ Jujutsu Kaisen

Ấn Giới là dự án độc lập. Các liên kết dưới đây dẫn tới trang chính thức của anime bằng tiếng Nhật.

- [Thủ ấn khi triển khai lãnh địa](https://jujutsukaisen.jp/goods/goods3876.php) gợi ý cách kích hoạt Vô Hạn bằng một tay. Ứng dụng chấp nhận cả hai ngón khép sát để webcam dễ phân biệt khớp.
- [Thương · 蒼](https://jujutsukaisen.jp/goods/goods4242.php) và [Hách · 赫](https://jujutsukaisen.jp/goods/goods4243.php) gợi ý hai dòng năng lượng xanh và đỏ của Song Cực.
- [Mô tả Hắc Thiểm](https://jujutsukaisen.jp/news/20250712_01.php) gợi ý hiệu ứng sét đen. Hai lần búng để tụ và bắn cầu là cách điều khiển riêng của ứng dụng.

Các hiệu ứng và âm thanh được tạo khi chạy. V1 dùng viền điện đỏ và xanh. V2 đặt lớp người giữa nền sao và hiệu ứng tiền cảnh, đồng thời chuyển cả ba chiêu sang tông xanh lam.

## Nhận diện trên thiết bị

- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) cung cấp 21 điểm khớp mỗi tay. `gestures.mjs` theo dõi chuyển động, `void-pose.mjs` kiểm tra ấn một tay, `personal.mjs` so khớp mẫu cá nhân.
- [MediaPipe Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) tách người và nền. `portrait.worker.mjs` ghép mặt nạ với chính khung hình đã phân tích. `cosmos.mjs` vẽ vũ trụ và viền sáng.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.4.0) chạy JavaScript và WebAssembly cục bộ. Xem [giấy phép](vendor/LICENSE) và [thông báo thư viện](vendor/NOTICE).

| Tải bản gốc | Tệp trong dự án | SHA-256 |
|---|---|---|
| [Nhận diện tay](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | `vendor/hand_landmarker.task` | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| [Tách người, khung ngang](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite) | `vendor/selfie_landscape.tflite` | `490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e` |

## Phông chữ

[Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro) và [Noto Serif Display](https://fonts.google.com/specimen/Noto+Serif+Display) đi kèm giấy phép SIL Open Font License cho [Be Vietnam Pro](assets/fonts/bevietnampro-OFL.txt) và [Noto Serif Display](assets/fonts/notoserifdisplay-OFL.txt).

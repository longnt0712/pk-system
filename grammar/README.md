# Ngữ pháp tiếng Anh · IELTS Room

Trang `/grammar/` dùng chung nội dung YAML cho chế độ đọc, bài tự kiểm tra và trình chiếu. Chọn **Global Success**, khối lớp và **Chiếu mục này** ở Unit muốn dạy. Nút **Trình chiếu** ở đầu chuyên đề mở từ slide bìa.

## Chạy thử và kiểm tra

Mở terminal ở thư mục `grammar/` với Node.js 24.

```sh
npm ci
npm run dev
npm run check
```

Mở địa chỉ Vite in ra sau khi chạy `dev`. Kiểm tra nội dung trong một terminal khác. Mũi tên hoặc Space hiện lần lượt nội dung và đáp án. Dùng **F** để bật hoặc tắt toàn màn hình, **S** để mở ghi chú giáo viên, **Esc** để xem tổng quan và **B** để tạm che slide. Có thể gửi đường dẫn đang hiển thị trên thanh địa chỉ để người khác mở đúng slide. Với **In / lưu PDF** trên Chrome, chọn lưu PDF, tắt lề và bật in đồ họa nền. [Hướng dẫn in của Reveal.js](https://revealjs.com/pdf-export/)

## Thêm và sửa chuyên đề

- Sao chép `content/_mau.yaml` sang một tệp mới có tên không dấu. Trường `id` phải duy nhất và được dùng trong đường dẫn.
- Đặt `group` để xếp chuyên đề trên trang chủ, `grade` để lọc theo lớp, `parts` để chia Unit. Mỗi mục trong `blocks` sẽ hiện ở trang đọc và tạo slide tương ứng.
- Trong ví dụ, `[[...]]` tô cam, `{{...}}` tô xanh và `__...__` gạch chân. Trường `teacher` dùng cho ghi chú trên màn hình giáo viên. `answer` nhận một chuỗi hoặc một danh sách đáp án được chấp nhận.
- Bộ Global Success gồm 12 tệp `content/global-success-lop-*.yaml`. Phần giải thích, ví dụ và bài tập do IELTS Room soạn theo phạm vi từng Unit. Mục **Nguồn đối chiếu** nằm cuối trang bài học. Dùng trạng thái `can-duyet` trong thời gian rà soát và đổi sang `da-duyet` sau khi kiểm tra.
- Chạy `npm run check` sau khi sửa. Script báo tệp, phần và block có lỗi.

## Đưa lên mạng

### IELTS Room và hosting riêng

`npm run build` tạo bản tích hợp tại `../richy/app/grammar/`. Cập nhật cùng commit chứa nội dung hoặc giao diện mới để bản phục vụ ở `/grammar/` dùng đúng mã.

`npm run build:dist` tạo bản độc lập tại `grammar/dist/`. Kiểm tra bằng `npm run preview`. Tải nội dung bên trong `dist/` lên thư mục web mong muốn, ví dụ `/grammar/` ở một hosting tĩnh khác. Liên kết giữa các bài dùng hash, nên các liên kết sâu hoạt động ở cả tên miền riêng và thư mục con.

### GitHub Pages

Khi muốn xuất bản một bản riêng, chọn **Settings → Pages → Source → GitHub Actions**, rồi tạo workflow theo ví dụ dưới đây ở `.github/workflows/grammar-pages.yml`. Workflow theo dõi thay đổi mã nguồn và nội dung Grammar. [Hướng dẫn triển khai Vite](https://vite.dev/guide/static-deploy.html#github-pages)

```yaml
name: Publish Grammar to GitHub Pages
on:
  push:
    branches: [main]
    paths:
      - 'grammar/**'
      - '.github/workflows/grammar-pages.yml'
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: grammar-pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: github-pages
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: grammar/package-lock.json
      - run: npm ci
        working-directory: grammar
      - run: npm run build:dist
        working-directory: grammar
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: grammar/dist
      - uses: actions/deploy-pages@v5
```

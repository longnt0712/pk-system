# Ngữ pháp tiếng Anh · IELTS Room

Trang `/grammar/` dùng chung nội dung YAML cho chế độ đọc, bài tự kiểm tra và trình chiếu. Chọn **Ngữ pháp tổng quát** để học theo mức độ hoặc **Global Success lớp 1–12** để học theo sách. Chọn **Chiếu mục này** để mở slide bài đang đọc hoặc **Chiếu cả chuyên đề** trong mục lục để bắt đầu từ slide bìa.

Trang đọc mở từng bài. Dùng mục lục để chuyển bài hoặc chọn **Xem cả chuyên đề** khi cần tra cứu. Trả lời đúng toàn bộ câu luyện tập hoặc bấm **Đánh dấu đã học** để cập nhật tiến độ. Nút **Học tiếp** trên trang chủ nhớ bài trên trình duyệt đang dùng.

## Lộ trình tổng quát

- **Nền tảng**. Thành phần câu, câu hỏi, phủ định, danh từ, đại từ, mạo từ, lượng từ, tính từ, trạng từ, giới từ và các thì trước hết cần để giao tiếp.
- **Trung cấp**. Quá khứ và tương lai, so sánh, cụm động từ, các dạng theo sau động từ, bị động, sai khiến, điều kiện, mệnh đề, tường thuật và phối hợp thì.
- **Nâng cao**. Điều ước và giả định, suy đoán, câu chẻ, đảo ngữ, bàng thái cách và liên kết văn bản.

Các mức trên phân loại độ khó của cấu trúc. Câu ví dụ và bài tập dùng từ vựng thông dụng ở mức A1–B1, kể cả khi cấu trúc thuộc mức nâng cao. Phạm vi tham khảo các nhóm kiến thức trong sách của Mai Lan Hương và Hà Thanh Uyên cùng tài liệu LearnEnglish. Phần giảng, ví dụ và bài tập được soạn riêng cho trang web. [Bản đọc thử của Zenbooks](https://file.hstatic.net/1000230347/file/giai_thich_ngu_phap_tieng_anh_demo_a771236bda8d489f8fa5c0da91a7b2f7.pdf#page=3) · [British Council LearnEnglish](https://learnenglish.britishcouncil.org/free-resources/grammar) · [Danh mục từ vựng Oxford](https://www.oxfordlearnersdictionaries.com/about/wordlists/oxford3000-5000)

## Chạy thử và kiểm tra

Mở terminal ở thư mục `grammar/` với Node.js 24.

```sh
npm ci
npm run dev
npm run check
```

Mở địa chỉ Vite in ra sau khi chạy `dev`. Kiểm tra nội dung trong một terminal khác. Mũi tên hoặc Space hiện lần lượt nội dung và đáp án. Dùng **F** để bật hoặc tắt toàn màn hình, **S** để mở ghi chú giáo viên, **Esc** để xem tổng quan và **B** để tạm che slide. Có thể gửi đường dẫn đang hiển thị trên thanh địa chỉ để người khác mở đúng slide. Với **In / lưu PDF** trên Chrome, chọn lưu PDF, tắt lề và bật in đồ họa nền. [Hướng dẫn in của Reveal.js](https://revealjs.com/pdf-export/)

<details>
<summary>Ảnh bìa trang Grammar</summary>

Ảnh được tạo bằng công cụ ImageGen tích hợp. Hai kích thước WebP nằm trong `src/assets/`.

> Use case: photorealistic-natural. Asset type: featured image for the right side of an English grammar learning website hero. A quiet study corner in morning daylight. Open cream exercise notebook with subtly ruled pages, a simple dark forest-green hardcover book, a sharpened terracotta pencil and three small lavender and green paper tabs, on a warm cream oak desk. Include only abstract tiny pen underlines on the notebook, no recognizable letters or words. Editorial study photography, tactile paper and linen, soft directional sunlight from the top left and clean natural shadows, slightly angled close-up from overhead. Center the open notebook and books so they remain recognizable in a wide crop at 2:1 as well as landscape 4:3. Calm, welcoming, contemporary. Use warm ivory, deep pine green, soft dusty lavender, and muted terracotta. No people, no logos, no watermarks, no text overlay, no interface elements.

</details>

## Thêm và sửa chuyên đề

- Sao chép `content/_mau.yaml` sang một tệp mới có tên không dấu. Trường `id` phải duy nhất và được dùng trong đường dẫn.
- Đặt `group` để xếp chuyên đề và `order` để sắp xếp trong nhóm. Dùng `band` để lọc theo mức độ cho bộ tổng quát, hoặc nhóm `Global Success` và `grade` để lọc theo lớp. Mỗi mục trong `blocks` sẽ hiện ở trang đọc và tạo slide tương ứng.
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

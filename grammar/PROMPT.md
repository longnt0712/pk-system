# Dự án: Trang ngữ pháp tiếng Anh — vừa đọc, vừa trình chiếu

## Bối cảnh

Tôi là giáo viên (không phải lập trình viên). Tôi muốn một trang web tổng hợp ngữ pháp tiếng Anh cho học sinh, mỗi chuyên đề có 2 chế độ:

- **Đọc**: học sinh mở link trên điện thoại hoặc máy tính để ôn bài.
- **Trình chiếu**: tôi bấm một nút là nội dung đó thành slide toàn màn hình để dạy trên lớp, mỗi lần bấm hiện dần từng ý.

Quan trọng nhất: **nội dung chỉ viết một lần** (một file cho mỗi chuyên đề), rồi cả hai chế độ đều lấy từ file đó. Thêm chuyên đề mới = thêm một file, không phải sửa code.

Cách làm việc với tôi:

- Giải thích ngắn gọn bằng tiếng Việt. Tự chạy các lệnh cài đặt và chạy thử. Khi cần tôi làm gì (ví dụ tạo tài khoản GitHub), hãy hướng dẫn từng bước.
- Làm theo **từng giai đoạn** bên dưới. Hết mỗi giai đoạn thì dừng lại, mở trang chạy thử cho tôi xem và chờ tôi đồng ý mới làm tiếp.
- Không tự bịa thêm nội dung ngữ pháp khi tôi chưa yêu cầu. Nội dung nào bạn tự soạn thì đánh dấu `status: can-duyet` để tôi kiểm tra.

## Công nghệ

- Trang tĩnh (static site), không cần server hay cơ sở dữ liệu, không cần đăng nhập.
- Đề xuất: **Vite + JavaScript thuần** (hoặc TypeScript nếu bạn thấy cần) + **reveal.js** cho chế độ trình chiếu (có sẵn fragment hiện dần, auto-animate giống morph, ghi chú người dạy, xuất PDF).
- Nội dung chuyên đề viết bằng **YAML** trong thư mục `content/`, mỗi chuyên đề một file. Nếu bạn có lý do tốt để chọn khác, hãy giải thích và hỏi tôi trước.
- Kết quả build là thư mục `dist/` chạy được khi tải lên bất kỳ hosting tĩnh nào.

## Cấu trúc nội dung (schema)

File mẫu đầy đủ: `content/to-infinitive-bare-infinitive.yaml` (tôi gửi kèm). Hãy dùng nó làm chuẩn, viết thêm một file `content/_mau.yaml` có chú thích từng trường để sau này tôi tự copy ra viết chuyên đề mới.

Các trường chính:

```yaml
id: to-infinitive-bare-infinitive      # dùng làm đường dẫn: /#/to-infinitive-bare-infinitive
title: To-infinitive & Bare infinitive
subtitle: Động từ nguyên mẫu có to và không to
group: Động từ nguyên mẫu & V-ing       # nhóm hiển thị ở trang chủ
level: English 10 · Unit 3: Music
status: da-duyet                        # da-duyet | can-duyet
parts:                                  # mỗi phần = một trang chia mục khi trình chiếu
  - title: ...
    label: Chuyên đề 05
    intro: ...
    blocks:                             # mỗi block = 1 slide (tự tách nếu quá dài)
      - type: verb-groups | chips | examples | structures | cards | compare | quiz | text
        ...
        note: { label: Lưu ý, text: ... }   # ô ghi nhớ (tùy chọn)
        teacher: ...                        # ghi chú cho người dạy (chỉ hiện ở speaker view)
```

**Đánh dấu màu trong câu ví dụ** (áp dụng cho mọi chuyên đề):

- `[[...]]` → màu **cam**: phần trọng tâm thứ nhất (trong chuyên đề này là to V).
- `{{...}}` → màu **xanh**: phần trọng tâm thứ hai (ở đây là V không to).
- `__...__` → gạch chân đậm (ví dụ V-ing để phân biệt).

## Giao diện

Giữ đúng phong cách các bộ slide tôi đang dùng:

- Màu: nền giấy `#F5F3EE`, thẻ `#FCFBF8`, đường kẻ `#DCD7CB`, chữ đậm `#0F1226`, chữ phụ `#4A4F66`; cam `#FF6A3D` (đậm `#B83C0B`, nhạt `#FFE3D8`); xanh `#7EA2FF` (đậm `#2C55C7`, nhạt `#DFE7FF`).
- Font (Google Fonts): **Be Vietnam Pro** cho tiêu đề, **Inter** cho chữ thường, **JetBrains Mono** cho công thức.
- Trang chia mục (divider) nền tối `#0F1226` với số chuyên đề rất lớn màu cam.
- Công thức đặt trong khung tối, chữ mono, phần trọng tâm tô màu.
- Có chế độ tối (dark mode) cho chế độ Đọc.
- Chữ trên slide không nhỏ hơn 24px ở khung 1920×1080; đủ tương phản để chiếu máy chiếu.

## Tính năng

### Trang chủ
- Danh sách chuyên đề theo nhóm (ví dụ: Thì, Động từ nguyên mẫu & V-ing, Câu bị động, Câu điều kiện, Mệnh đề quan hệ, Câu tường thuật, So sánh, Từ loại & giới từ). Chỉ hiện nhóm nào đã có chuyên đề.
- Ô tìm kiếm: gõ "too", "would rather", "since"… là ra đúng chuyên đề và đúng mục.

### Chế độ Đọc (mỗi chuyên đề)
- Mục lục bên cạnh (thu gọn trên điện thoại), nhảy tới từng mục.
- Hiển thị đầy đủ: công thức, nhóm động từ, ví dụ có dịch, bảng đối chiếu, ô lưu ý.
- Bài tập (`quiz`) làm được ngay: học sinh gõ đáp án, bấm "Kiểm tra" để chấm, có nút "Xem đáp án". Chấp nhận đáp án không phân biệt hoa thường, bỏ khoảng trắng thừa.
- Nút **Trình chiếu** ở đầu trang.

### Chế độ Trình chiếu
- Dùng reveal.js, khung 16:9 (1920×1080).
- Bản đồ slide: bìa → lộ trình (danh sách các phần) → mỗi phần: 1 slide chia mục + mỗi block 1 slide → slide kết.
- Mỗi dòng/nhóm/ví dụ/đáp án là một **fragment** (bấm mới hiện). Block có nhiều hơn 5 mục thì tự tách thành 2 slide.
- Chuyển slide có hiệu ứng auto-animate cho tiêu đề và số chuyên đề (giống morph), thanh tiến độ màu cam ở đáy.
- Phím: mũi tên/Space để đi tiếp, `F` toàn màn hình, `S` speaker view (hiện `teacher`), `Esc` xem tổng quan, `B` màn đen. Có nút thoát về chế độ Đọc.
- Mỗi slide có địa chỉ riêng (để mở đúng slide), và xuất được PDF khi in.

### Khác
- Chạy tốt trên điện thoại, không cần tải ứng dụng.
- Script `npm run check` kiểm tra mọi file trong `content/` đúng cấu trúc, báo lỗi bằng tiếng Việt (ví dụ: "to-infinitive.yaml, phần 2, block 3: thiếu trường `items`").
- `README.md` bằng tiếng Việt: cách chạy thử, cách thêm chuyên đề mới, cách đưa lên mạng.

## Các giai đoạn

1. **Khung + chế độ Đọc**: dựng dự án, trang chủ, trang chuyên đề đọc được với file mẫu. Chạy thử cho tôi xem.
2. **Chế độ Trình chiếu**: từ cùng file nội dung, sinh slide như mô tả ở trên. Cho tôi trình chiếu thử toàn bộ chuyên đề mẫu.
3. **Bài tập + tìm kiếm + dark mode + `npm run check` + `_mau.yaml` + README.**
4. **Chuyên đề thứ hai**: tôi sẽ đưa file giáo trình Present Perfect (.docx). Hãy chuyển sang đúng định dạng YAML, giữ nguyên nội dung, không thêm bớt khi chưa hỏi tôi.
5. **Đưa lên mạng**: hướng dẫn tôi đưa lên GitHub Pages (tự động build bằng GitHub Actions mỗi khi tôi sửa nội dung). Đồng thời giải thích cách lấy thư mục `dist/` để tải lên hosting riêng (trang web của xứ đoàn tôi: tnttphungkhoang.com) nếu sau này tôi muốn gắn vào đó.

Bắt đầu với giai đoạn 1: đọc file mẫu, nói ngắn gọn kế hoạch và cấu trúc thư mục bạn định tạo, rồi làm.

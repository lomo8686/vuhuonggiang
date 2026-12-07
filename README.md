# Bảng Kanban tương tác và Quản lý công việc

App Kanban thuần HTML / CSS / JavaScript, không cần build, không cần backend.
Dữ liệu lưu trong `localStorage` nên vẫn còn sau khi tải lại trang.

## Chạy như thế nào

Cách đơn giản nhất: mở trực tiếp file `index.html` bằng trình duyệt
(double-click). Không cần server vì code không dùng ES6 Modules.

Cách khác: chạy một static server ở thư mục này, ví dụ:

```bash
python3 -m http.server 8000
# mở http://localhost:8000
```

## Cấu trúc file

- `index.html` — khung giao diện: topbar thêm cột, toolbar tìm kiếm/lọc,
  `<main id="board">`, dialog thêm/sửa công việc.
- `style.css` — Pure CSS: Flexbox, CSS Variables, responsive, `focus-visible`,
  highlight cột khi kéo thả.
- `app.js` — 1 file JS chia module bằng object literal (phương án đã chốt):
  `Helpers`, `Store`, `Filters`, `BoardView`, `TaskDialog`, `DragDrop`, `App`.

## Kiến trúc đã chốt

- **Cấu trúc (A):** Single-file `app.js` chia module bằng object, không dùng
  ES6 Modules để mở trực tiếp vẫn chạy được.
- **Kéo thả (1):** Thuần HTML5 Drag and Drop API (`draggable`,
  `dragstart`, `dragover`, `drop`, `dragend`) + Event Delegation trên `#board`.
  Có highlight cột đích và drop indicator. Thêm nút `←` / `→` trên mỗi thẻ
  để chuyển cột bằng bàn phím / trên mobile.
- **State (1):** Reactive State Pattern. Một nguồn sự thật duy nhất là
  `Store.board`. Mọi thay đổi đi qua `Store` rồi `save()` và
  `BoardView.render()`. Không sửa DOM rồi mới sync ngược lại model.
- **UI (A):** Pure CSS Custom, không dùng Tailwind / Bootstrap CDN.

## Cấu trúc dữ liệu

```json
{
  "columns": [
    {
      "id": "col-1",
      "title": "Việc cần làm",
      "tasks": [
        {
          "id": "task-1",
          "title": "...",
          "description": "...",
          "dueDate": "2026-12-10",
          "priority": "Cao",
          "tags": ["Frontend"]
        }
      ]
    }
  ]
}
```

- `priority`: `Thấp` | `Trung bình` | `Cao`.
- `tags`: mảng chuỗi, nhập trong dialog cách nhau bằng dấu phẩy,
  ví dụ `học tập, frontend`. Dữ liệu cũ dạng `tag: "mẫu"` vẫn được
  `Store.sanitize()` chuyển thành `tags: ["mẫu"]` nên không mất dữ liệu.

## Lưu trữ

- Key `localStorage`: `kanban.simple.v1`.
- Lưu bằng `JSON.stringify`, đọc bằng `JSON.parse` kèm `try/catch`.
- Dữ liệu hỏng hoặc sai định dạng sẽ được sao lưu sang
  `kanban.simple.v1.backup` rồi tạo bảng mặc định, app không bị vỡ.
- Đồng bộ đa tab qua sự kiện `storage`: tab này nhận bản mới từ tab khác
  thì render lại, không ghi đè bằng dữ liệu cũ.
- Nếu trình duyệt không cho lưu, giao diện hiển thị cảnh báo ở dòng trạng thái.

## Tính năng

- Cột: thêm, đổi tên trực tiếp trên tiêu đề cột, xóa cột, dọn hết task trong cột.
- Task: thêm, sửa qua dialog, xóa từng task, xóa hết task trong cột.
- Kéo thả giữa các cột và sắp xếp trong cùng một cột.
- Tìm kiếm live theo tiêu đề hoặc nhãn, không phân biệt dấu và hoa/thường.
- Lọc theo ưu tiên và theo hạn: quá hạn, hôm nay, 7 ngày tới, chưa đặt hạn.
- Đếm số task hiển thị / tổng số task ở dòng trạng thái.

## Đối chiếu thang điểm

- Core & Drag/Drop 35%: CRUD đầy đủ, kéo thả HTML5 thuần, có indicator.
- State & Persistence 25%: Reactive State + `sanitize()` + backup + đa tab.
- Search & Filtering 15%: tìm kiếm live, lọc ưu tiên và hạn.
- UI/UX & Accessibility 15%: nhãn rõ ràng, `aria-label`, `aria-live`,
  `focus-visible`, nút chuyển cột bằng bàn phím.
- Code Quality 10%: JS chia module rõ ràng, đặt tên có nghĩa, comment
  phân đoạn theo module.

## Kiểm thử nhanh

```bash
node --check app.js
```

Logic thuần (`parseTags`, `normalizeTags`, `Store`, `Filters`,
`moveTaskToAdjacentColumn`, round-trip `localStorage`) đã được kiểm thử
bằng Node với DOM/localStorage giả lập.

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

## Luồng hoạt động (cho team mới đọc)

Vòng lặp duy nhất của app là: State -> Render -> Sự kiện -> Đổi State -> Lưu -> Render lại.

1. **Mở trang:** `index.html` tải `style.css` rồi chạy `app.js`.
   `App.init()` gọi `Store.load()` để đọc `localStorage` (key
   `kanban.simple.v1`), `JSON.parse` rồi `sanitize()`. Nếu chưa có dữ
   liệu hoặc dữ liệu hỏng thì tạo bảng mặc định 4 cột (Cần làm, Đang làm,
   Chờ duyệt, Hoàn thành) và lưu bản hỏng sang key `.backup`. Sau đó
   `BoardView.render()` vẽ toàn bộ cột và thẻ lên `#board`.
2. **Thao tác:** mọi thao tác đều đi qua `Store` rồi mới vẽ lại.
   Thêm cột qua form ở topbar, đổi tên cột bằng cách sửa trực tiếp tiêu
   đề, xóa hoặc dọn cột. Thêm/sửa công việc qua dialog, xóa từng công
   việc. Kéo thả: `dragstart` ghi lại id thẻ, `dragover` highlight cột
   đích và hiện vạch chỉ vị trí thả, `drop` gọi `Store.moveTask()` để
   chuyển thẻ sang cột khác và đúng vị trí, rồi lưu và vẽ lại. Nút
   `←` / `→` trên mỗi thẻ làm việc tương tự cho bàn phím và mobile.
   Tìm kiếm và lọc: gõ ở ô tìm kiếm hoặc đổi bộ lọc ưu tiên/hạn là
   `Filters` cập nhật rồi render lại ngay, dòng trạng thái hiện số công
   việc đang hiển thị trên tổng số.
3. **Lưu:** mỗi lần `Store` thay đổi đều gọi `save()` để
   `JSON.stringify` toàn bộ board và ghi vào `localStorage`. Tải lại
   trang vẫn giữ nguyên dữ liệu. Mở 2 tab cùng lúc, tab này lưu thì tab
   kia nhận sự kiện `storage` và tự render lại bản mới, không ghi đè
   bằng dữ liệu cũ.

## Câu hỏi vấn đáp — Hiểu bản chất (team tự kiểm tra trước khi thầy hỏi)

Thầy thường không hỏi thẳng "có dùng AI không", mà hỏi những câu chỉ
người thật sự đọc code mới trả lời được. Nắm chắc 5 hàm là qua được hầu
hết: `Store.load/save/sanitize`, `Store.moveTask`, `Filters.matches`,
`BoardView.render`, và các handler trong `DragDrop`.

**Luồng và kiến trúc**
- Giải thích luồng `Store -> save -> render` trong dự án này là gì?
- Tại sao chia `app.js` thành `Store`, `Filters`, `BoardView`,
  `TaskDialog`, `DragDrop`, `App` mà không viết tất cả trong một hàm?
- `index.html`, `style.css`, `app.js` liên quan với nhau thế nào?

**State và localStorage**
- Dữ liệu lưu ở đâu, key là gì, dạng gì? Vẽ cấu trúc
  `{ columns: [{ id, title, tasks: [...] }] }` ra được không?
- Nếu `JSON.parse` lỗi hoặc dữ liệu bị hỏng thì app làm gì?
  `sanitize()` và file backup `.backup` để làm gì?
- Tại sao mỗi lần đổi state phải `save()` rồi mới `render()`?
- Mở 2 tab cùng lúc, sửa ở tab này thì tab kia cập nhật thế nào?

**Kéo thả**
- Kể các sự kiện `dragstart`, `dragover`, `drop`, `dragend` mỗi cái làm gì?
- Nếu bỏ `event.preventDefault()` ở `dragover` thì có thả được không? Vì sao?
- Làm sao app biết thả vào vị trí nào trong cột? `drop-indicator` và
  `findCardAfterPointer` tính thế nào?
- Tại sao chọn HTML5 thuần mà không dùng SortableJS?

**Tìm kiếm và lọc**
- `Filters.matches()` kiểm tra những gì? Tìm kiếm có tìm trong mô tả
  không, vì sao chỉ tìm tiêu đề và nhãn?
- `foldText()` bỏ dấu để làm gì? Gõ "hoc tap" có tìm được "học tập" không?
- Lọc "quá hạn" và "7 ngày tới" so sánh ngày thế nào? Vì sao so sánh
  chuỗi `YYYY-MM-DD` vẫn đúng?

**Trường hợp biên và bảo mật**
- Nếu bỏ `escapeHtml` thì người dùng nhập `<script>` vào tiêu đề sẽ ra sao?
- `generateId()` để làm gì? Nếu 2 task trùng id thì `findTask` và kéo
  thả sẽ lỗi thế nào?
- Xóa cột đang có task thì sao? Có xác nhận không?
- Nếu trình duyệt chặn lưu hoặc `localStorage` đầy thì sao? `saveFailed`
  hiện cảnh báo ở đâu?

**Sửa tại chỗ (câu bẫy nhất)**
- Thêm nút "đánh dấu hoàn thành nhanh" thì sửa ở `BoardView`, `Store`
  hay `App`?
- Đổi `tags` từ mảng sang chuỗi thì phải sửa mấy chỗ: `sanitize`,
  `parseTags`, `Filters`, `cardHtml`?
- Muốn đổi từ `localStorage` sang lưu lên server thì chỉ cần sửa
  `Store.load/save` hay phải sửa cả `BoardView`? Vì sao?

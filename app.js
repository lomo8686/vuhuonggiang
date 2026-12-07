"use strict";

/* =====================================================
 * 1. HELPERS – small functions used by every module
 * ===================================================== */
const STORAGE_KEY = 'kanban.simple.v1';
const PRIORITIES = ['Thấp', 'Trung bình', 'Cao'];
const PRIORITY_CLASS = { 'Thấp': 'low', 'Trung bình': 'medium', 'Cao': 'high' };

const queryElement = (selector, root = document) => root.querySelector(selector);
const generateId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Escape user text before inserting it into HTML (prevents HTML injection)
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

// Date "today + offsetDays" as "YYYY-MM-DD"
const isoDate = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

// Lower-case and strip accents so "quan trong" matches "Quan trọng"
const foldText = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

// Accept both the new spec shape tags: [...] and the old shape tag: "x"
const normalizeTags = (task) => {
  const raw = Array.isArray(task.tags) ? task.tags : (task.tag ? [task.tag] : []);
  return [...new Set(raw.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 5);
};

// "học tập, frontend" -> ["học tập", "frontend"]
const parseTags = (text) => [...new Set(String(text).split(',').map((tag) => tag.trim()).filter(Boolean))].slice(0, 5);

/* =====================================================
 * 2. STORE – board data + localStorage
 * Shape (theo spec): { columns: [{ id, title, tasks: [{ id, title, description, dueDate, priority, tags }] }] }
 * priority: 'Thấp' | 'Trung bình' | 'Cao'; tags: string[] (vd: ["Frontend"])
 * ===================================================== */
const Store = {
  board: { columns: [] },
  saveFailed: false, // true while the browser refuses to store the board

  createDefaultBoard() {
    const columns = ['Cần làm', 'Đang làm', 'Chờ duyệt', 'Hoàn thành'].map((title) => ({ id: generateId(), title, tasks: [] }));
    columns[0].tasks.push(
      { id: generateId(), title: 'Thử kéo thẻ này sang cột khác', description: 'Thả vào cột bất kỳ.', dueDate: '', priority: 'Trung bình', tags: ['mẫu'] },
      { id: generateId(), title: 'Thêm công việc của bạn', description: 'Dùng nút “Thêm công việc” ở cuối mỗi cột.', dueDate: isoDate(3), priority: 'Cao', tags: ['mẫu'] }
    );
    return { columns };
  },

  // Check data read from localStorage so corrupted data cannot break the app
  sanitize(rawBoard) {
    const columns = rawBoard.columns.filter((column) => column && typeof column === 'object').map((column) => ({
      id: String(column.id || generateId()),
      title: String(column.title || 'Chưa đặt tên'),
      tasks: (Array.isArray(column.tasks) ? column.tasks : []).filter((task) => task && task.title).map((task) => ({
        id: String(task.id || generateId()),
        title: String(task.title),
        description: String(task.description || ''),
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) ? task.dueDate : '',
        priority: PRIORITIES.includes(task.priority) ? task.priority : 'Trung bình',
        tags: normalizeTags(task),
      })),
    }));
    return { columns };
  },

  load() {
    let rawText = null;
    try {
      rawText = localStorage.getItem(STORAGE_KEY);
      const parsed = JSON.parse(rawText);
      if (parsed && Array.isArray(parsed.columns)) { this.board = this.sanitize(parsed); return; }
    } catch (error) {
      console.warn('Không đọc được dữ liệu đã lưu.', error);
    }
    // Unreadable or wrongly shaped data: keep a copy before the default board replaces it
    try { if (rawText) localStorage.setItem(STORAGE_KEY + '.backup', rawText); } catch (e) { /* ignore */ }
    this.board = this.createDefaultBoard();
    this.save();
  },

  // Take over a board written by another tab; returns false when the text is not a valid board
  loadFromText(rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.columns)) return false;
      this.board = this.sanitize(parsed);
      return true;
    } catch (error) {
      return false;
    }
  },

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.board));
      if (this.saveFailed) { this.saveFailed = false; BoardView.updateStatus(); }
    } catch (error) {
      this.saveFailed = true;
      BoardView.updateStatus();
    }
  },

  findColumn(columnId) {
    return this.board.columns.find((column) => column.id === columnId);
  },

  // Returns { column, index, task } or null
  findTask(taskId) {
    for (const column of this.board.columns) {
      const index = column.tasks.findIndex((task) => task.id === taskId);
      if (index !== -1) return { column, index, task: column.tasks[index] };
    }
    return null;
  },

  addColumn(title) { this.board.columns.push({ id: generateId(), title, tasks: [] }); this.save(); },
  renameColumn(columnId, title) { this.findColumn(columnId).title = title; this.save(); },
  deleteColumn(columnId) { this.board.columns = this.board.columns.filter((column) => column.id !== columnId); this.save(); },
  clearColumn(columnId) { this.findColumn(columnId).tasks = []; this.save(); },

  // Create (no taskFields.id) or update; moves the task when the column changed
  saveTask(taskFields, columnId) {
    const found = taskFields.id ? this.findTask(taskFields.id) : null;
    // The chosen column may have been deleted in another tab while the dialog was open
    const targetColumn = this.findColumn(columnId) || (found && found.column) || this.board.columns[0];
    if (!targetColumn) return;
    if (found) {
      Object.assign(found.task, taskFields);
      if (found.column !== targetColumn) {
        found.column.tasks.splice(found.index, 1);
        targetColumn.tasks.push(found.task);
      }
    } else {
      targetColumn.tasks.push({ ...taskFields, id: generateId() });
    }
    this.save();
  },

  deleteTask(taskId) {
    const found = this.findTask(taskId);
    if (found) found.column.tasks.splice(found.index, 1);
    this.save();
  },

  // Move a task into a column, before referenceTaskId (or at the end)
  moveTask(taskId, targetColumnId, referenceTaskId) {
    const found = this.findTask(taskId);
    const targetColumn = this.findColumn(targetColumnId);
    if (!found || !targetColumn || referenceTaskId === taskId) return;
    found.column.tasks.splice(found.index, 1);
    let newIndex = referenceTaskId ? targetColumn.tasks.findIndex((task) => task.id === referenceTaskId) : -1;
    if (newIndex < 0) newIndex = targetColumn.tasks.length;
    targetColumn.tasks.splice(newIndex, 0, found.task);
    this.save();
  },

  // Keyboard / mobile alternative to drag-and-drop: move to the previous / next column
  moveTaskToAdjacentColumn(taskId, direction) {
    const found = this.findTask(taskId);
    if (!found) return;
    const currentIndex = this.board.columns.indexOf(found.column);
    const targetColumn = this.board.columns[currentIndex + direction];
    if (!targetColumn) return;
    this.moveTask(taskId, targetColumn.id, null);
  },
};

/* =====================================================
 * 3. FILTERS – live search + priority + due date
 * ===================================================== */
const Filters = {
  searchText: '',
  priority: 'all',
  dueRange: 'all',

  isActive() {
    return Boolean(this.searchText.trim()) || this.priority !== 'all' || this.dueRange !== 'all';
  },

  matches(task) {
    const query = foldText(this.searchText.trim());
    if (query && !foldText(task.title).includes(query) && !task.tags.some((tag) => foldText(tag).includes(query))) return false;
    if (this.priority !== 'all' && task.priority !== this.priority) return false;

    const today = isoDate(0);
    switch (this.dueRange) {
      case 'overdue': return Boolean(task.dueDate) && task.dueDate < today;
      case 'today': return task.dueDate === today;
      case 'week': return Boolean(task.dueDate) && task.dueDate >= today && task.dueDate <= isoDate(7);
      case 'none': return !task.dueDate;
      default: return true;
    }
  },

  reset() {
    this.searchText = '';
    this.priority = 'all';
    this.dueRange = 'all';
    queryElement('#search-input').value = '';
    queryElement('#priority-filter').value = 'all';
    queryElement('#due-filter').value = 'all';
  },
};

/* =====================================================
 * 4. BOARD VIEW – draws columns and cards
 * ===================================================== */
const BoardView = {
  boardElement: queryElement('#board'),
  statusElement: queryElement('#status'),

  setStatus(text) { this.statusElement.textContent = text; },

  cardHtml(task) {
    const isOverdue = task.dueDate && task.dueDate < isoDate(0);
    const [year, month, day] = task.dueDate.split('-');
    const dueText = task.dueDate ? `<span class="${isOverdue ? 'overdue' : ''}">${isOverdue ? 'Quá hạn: ' : 'Hạn '}${day}/${month}/${year}</span>` : '';
    return `<article class="card priority-${PRIORITY_CLASS[task.priority]}" draggable="true" data-task-id="${escapeHtml(task.id)}">
      <h3>${escapeHtml(task.title)}</h3>
      ${task.description ? `<p>${escapeHtml(task.description)}</p>` : ''}
      <div class="meta">
        <span class="priority-text">Ưu tiên ${escapeHtml(task.priority)}</span>
        ${task.tags.map((tag) => `<span class="chip">#${escapeHtml(tag)}</span>`).join('')}${dueText}
        <span class="card-actions">
          <button class="icon-btn" type="button" data-action="move-task-left" aria-label="Chuyển công việc ${escapeHtml(task.title)} sang cột trước">←</button>
          <button class="icon-btn" type="button" data-action="move-task-right" aria-label="Chuyển công việc ${escapeHtml(task.title)} sang cột sau">→</button>
          <button class="icon-btn" type="button" data-action="edit-task" aria-label="Sửa công việc ${escapeHtml(task.title)}">Sửa</button>
          <button class="icon-btn danger" type="button" data-action="delete-task" aria-label="Xóa công việc ${escapeHtml(task.title)}">Xóa</button>
        </span>
      </div></article>`;
  },

  columnHtml(column) {
    const visibleTasks = column.tasks.filter((task) => Filters.matches(task));
    const listHtml = visibleTasks.length
      ? visibleTasks.map((task) => this.cardHtml(task)).join('')
      : `<p class="hint">${Filters.isActive() ? 'Không có công việc phù hợp' : 'Chưa có công việc'}</p>`;
    const title = escapeHtml(column.title);
    return `<section class="column" data-column-id="${escapeHtml(column.id)}">
      <div class="column-head">
        <input class="column-title" value="${title}" maxlength="40" aria-label="Tên cột">
        <span class="count" aria-label="${column.tasks.length} công việc">${column.tasks.length}</span>
        <button class="icon-btn" type="button" data-action="clear-column" aria-label="Xóa hết công việc trong cột ${title}">Dọn cột</button>
        <button class="icon-btn danger" type="button" data-action="delete-column" aria-label="Xóa cột ${title}">Xóa cột</button>
      </div>
      <div class="task-list">${listHtml}</div>
      <button class="btn add-task" type="button" data-action="add-task">+ Thêm công việc</button>
    </section>`;
  },

  render() {
    const columns = Store.board.columns;
    this.boardElement.innerHTML = columns.length
      ? columns.map((column) => this.columnHtml(column)).join('')
      : '<p class="empty">Chưa có cột nào. Hãy thêm cột ở phía trên.</p>';
    this.updateStatus();
  },

  // Task count, plus the save warning so a re-render cannot hide it
  updateStatus() {
    const columns = Store.board.columns;
    const totalTasks = columns.reduce((sum, column) => sum + column.tasks.length, 0);
    const shownTasks = columns.reduce((sum, column) => sum + column.tasks.filter((task) => Filters.matches(task)).length, 0);
    const countText = Filters.isActive() ? `Hiển thị ${shownTasks} / ${totalTasks} công việc` : `${totalTasks} công việc`;
    this.setStatus(Store.saveFailed
      ? `${countText} · Cảnh báo: trình duyệt không cho lưu, thay đổi sẽ mất khi tải lại trang.`
      : countText);
  },
};

/* =====================================================
 * 5. TASK DIALOG – create / edit a task
 * ===================================================== */
const TaskDialog = {
  dialog: queryElement('#task-dialog'),
  form: queryElement('#task-form'),

  open(task, columnId) {
    queryElement('#dialog-title').textContent = task ? 'Sửa công việc' : 'Công việc mới';
    queryElement('#task-column').innerHTML = Store.board.columns
      .map((column) => `<option value="${escapeHtml(column.id)}">${escapeHtml(column.title)}</option>`).join('');
    queryElement('#task-id').value = task ? task.id : '';
    queryElement('#task-title').value = task ? task.title : '';
    queryElement('#task-description').value = task ? task.description : '';
    queryElement('#task-due').value = task ? task.dueDate : '';
    queryElement('#task-priority').value = task ? task.priority : 'Trung bình';
    queryElement('#task-tags').value = task ? task.tags.join(', ') : '';
    queryElement('#task-column').value = columnId;
    this.dialog.showModal();
    queryElement('#task-title').focus();
  },

  submit() {
    const title = queryElement('#task-title').value.trim();
    if (!title) { queryElement('#task-title').focus(); return; }
    Store.saveTask({
      id: queryElement('#task-id').value || undefined,
      title,
      description: queryElement('#task-description').value.trim(),
      dueDate: queryElement('#task-due').value,
      priority: queryElement('#task-priority').value,
      tags: parseTags(queryElement('#task-tags').value),
    }, queryElement('#task-column').value);
    this.dialog.close();
    BoardView.render();
  },
};

/* =====================================================
 * 6. DRAG & DROP – HTML Drag and Drop API, event delegation on the board
 * ===================================================== */
const DragDrop = {
  draggedTaskId: null,
  dropIndicator: Object.assign(document.createElement('div'), { className: 'drop-indicator' }),

  // The card the dragged item should be placed before (null = end of the column)
  findCardAfterPointer(listElement, pointerY) {
    const cards = [...listElement.querySelectorAll('.card:not(.dragging)')];
    return cards.find((card) => {
      const box = card.getBoundingClientRect();
      return pointerY < box.top + box.height / 2;
    }) || null;
  },

  clearHighlights() {
    this.dropIndicator.remove();
    document.querySelectorAll('.column.drag-over').forEach((column) => column.classList.remove('drag-over'));
  },

  finish() {
    this.draggedTaskId = null;
    this.clearHighlights();
    document.querySelectorAll('.card.dragging').forEach((card) => card.classList.remove('dragging'));
  },

  init() {
    const board = BoardView.boardElement;

    board.addEventListener('dragstart', (event) => {
      const card = event.target.closest('.card');
      if (!card) return;
      this.draggedTaskId = card.dataset.taskId;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', this.draggedTaskId);
      setTimeout(() => card.classList.add('dragging'), 0);
    });

    board.addEventListener('dragover', (event) => {
      const column = event.target.closest('.column');
      if (!column || !this.draggedTaskId) return;
      event.preventDefault(); // required to allow dropping
      document.querySelectorAll('.column.drag-over').forEach((other) => other !== column && other.classList.remove('drag-over'));
      column.classList.add('drag-over'); // highlight the target column
      const list = queryElement('.task-list', column);
      const cardAfter = this.findCardAfterPointer(list, event.clientY);
      if (cardAfter) list.insertBefore(this.dropIndicator, cardAfter); else list.append(this.dropIndicator);
    });

    board.addEventListener('dragleave', (event) => {
      const column = event.target.closest('.column');
      if (column && !column.contains(event.relatedTarget)) { column.classList.remove('drag-over'); this.dropIndicator.remove(); }
    });

    board.addEventListener('drop', (event) => {
      const column = event.target.closest('.column');
      if (!column || !this.draggedTaskId) return;
      event.preventDefault();
      const nextElement = this.dropIndicator.nextElementSibling;
      const referenceTaskId = nextElement && nextElement.dataset.taskId ? nextElement.dataset.taskId : null;
      Store.moveTask(this.draggedTaskId, column.dataset.columnId, referenceTaskId);
      this.finish();
      BoardView.render();
    });

    board.addEventListener('dragend', () => this.finish());
  },
};

/* =====================================================
 * 7. APP – connects buttons and inputs to the modules
 * ===================================================== */
const App = {
  // One click listener for every button inside the board (event delegation)
  handleBoardClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const columnId = button.closest('.column').dataset.columnId;
    const card = button.closest('.card');
    const taskId = card && card.dataset.taskId;

    switch (button.dataset.action) {
      case 'add-task': TaskDialog.open(null, columnId); break;
      case 'move-task-left': Store.moveTaskToAdjacentColumn(taskId, -1); BoardView.render(); break;
      case 'move-task-right': Store.moveTaskToAdjacentColumn(taskId, 1); BoardView.render(); break;
      case 'edit-task': {
        const found = Store.findTask(taskId);
        TaskDialog.open(found.task, found.column.id);
        break;
      }
      case 'delete-task':
        if (confirm('Xóa công việc này?')) { Store.deleteTask(taskId); BoardView.render(); }
        break;
      case 'clear-column':
        if (confirm('Xóa tất cả công việc trong cột này?')) { Store.clearColumn(columnId); BoardView.render(); }
        break;
      case 'delete-column':
        if (confirm('Xóa cột này cùng mọi công việc bên trong?')) { Store.deleteColumn(columnId); BoardView.render(); }
        break;
    }
  },

  bindBoard() {
    const board = BoardView.boardElement;
    board.addEventListener('click', (event) => this.handleBoardClick(event));
    // Rename a column by editing its title
    board.addEventListener('change', (event) => {
      if (!event.target.classList.contains('column-title')) return;
      const columnId = event.target.closest('.column').dataset.columnId;
      const newTitle = event.target.value.trim();
      if (newTitle) Store.renameColumn(columnId, newTitle); else event.target.value = Store.findColumn(columnId).title;
    });
    board.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.classList.contains('column-title')) event.target.blur();
    });
  },

  bindToolbar() {
    queryElement('#search-input').addEventListener('input', (event) => { Filters.searchText = event.target.value; BoardView.render(); });
    queryElement('#priority-filter').addEventListener('change', (event) => { Filters.priority = event.target.value; BoardView.render(); });
    queryElement('#due-filter').addEventListener('change', (event) => { Filters.dueRange = event.target.value; BoardView.render(); });
    queryElement('#reset-filters').addEventListener('click', () => { Filters.reset(); BoardView.render(); });

    queryElement('#column-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = queryElement('#column-name');
      if (!input.value.trim()) return;
      Store.addColumn(input.value.trim());
      input.value = '';
      BoardView.render();
    });

    TaskDialog.form.addEventListener('submit', (event) => { event.preventDefault(); TaskDialog.submit(); });
    queryElement('#task-cancel').addEventListener('click', () => TaskDialog.dialog.close());
  },

  init() {
    Store.load();
    this.bindBoard();
    this.bindToolbar();
    DragDrop.init();
    // Another tab saved the board: show its version so this tab does not overwrite it with stale data
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      if (!Store.loadFromText(event.newValue)) return;
      DragDrop.finish();
      BoardView.render();
    });
    BoardView.render();
  },
};

App.init();

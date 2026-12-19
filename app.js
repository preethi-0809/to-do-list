/* ==========================================================================
   Clearlist — Interactive To-Do List Application
   Pure vanilla JavaScript with Local Storage persistence.
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "clearlist.tasks.v1";
  const INIT_KEY = "clearlist.initialized.v1";
  const THEME_KEY = "clearlist.theme.v1";

  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
  const VALID_PRIORITIES = new Set(["low", "medium", "high"]);
  const VALID_CATEGORIES = new Set(["personal", "work", "study", "health"]);

  // Application state
  const state = {
    tasks: [],
    filter: "all",       // "all" | "active" | "completed"
    category: "all",     // "all" | "personal" | "work" | "study" | "health"
    search: "",
    sort: "manual",      // "manual" | "newest" | "due" | "priority" | "alpha"
    editingId: null,
    draggedId: null,
    lastUndo: null,
    toastTimer: null,
    lastFocusedElement: null,
  };

  // DOM references
  const dom = {
    currentDate: document.getElementById("currentDate"),
    themeToggle: document.getElementById("themeToggle"),

    progressLabel: document.getElementById("progressLabel"),
    progressSub: document.getElementById("progressSub"),
    progressTrack: document.getElementById("progressTrack"),
    progressFill: document.getElementById("progressFill"),
    statTotal: document.getElementById("statTotal"),
    statActive: document.getElementById("statActive"),
    statDone: document.getElementById("statDone"),
    statOverdueWrap: document.getElementById("statOverdueWrap"),
    statOverdue: document.getElementById("statOverdue"),

    taskForm: document.getElementById("taskForm"),
    taskTitle: document.getElementById("taskTitle"),
    titleError: document.getElementById("titleError"),
    taskPriority: document.getElementById("taskPriority"),
    taskCategory: document.getElementById("taskCategory"),
    taskDueDate: document.getElementById("taskDueDate"),
    toggleNotesBtn: document.getElementById("toggleNotesBtn"),
    composerNotesWrap: document.getElementById("composerNotesWrap"),
    taskNotes: document.getElementById("taskNotes"),

    filterTabs: Array.from(document.querySelectorAll(".filter-tab")),
    countAll: document.getElementById("countAll"),
    countActive: document.getElementById("countActive"),
    countCompleted: document.getElementById("countCompleted"),
    searchInput: document.getElementById("searchInput"),
    categoryFilter: document.getElementById("categoryFilter"),
    sortSelect: document.getElementById("sortSelect"),

    dragHint: document.getElementById("dragHint"),
    taskList: document.getElementById("taskList"),
    emptyState: document.getElementById("emptyState"),
    emptyTitle: document.getElementById("emptyTitle"),
    emptyDesc: document.getElementById("emptyDesc"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),

    exportBtn: document.getElementById("exportBtn"),
    clearCompletedBtn: document.getElementById("clearCompletedBtn"),

    editModal: document.getElementById("editModal"),
    editForm: document.getElementById("editForm"),
    editTitle: document.getElementById("editTitle"),
    editTitleError: document.getElementById("editTitleError"),
    editPriority: document.getElementById("editPriority"),
    editCategory: document.getElementById("editCategory"),
    editDueDate: document.getElementById("editDueDate"),
    editNotes: document.getElementById("editNotes"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),

    toast: document.getElementById("toast"),
    toastMessage: document.getElementById("toastMessage"),
    toastAction: document.getElementById("toastAction"),
  };

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getOffsetISO(daysFromToday) {
    const date = new Date();
    date.setDate(date.getDate() + daysFromToday);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isOverdue(task) {
    return Boolean(!task.completed && task.dueDate && task.dueDate < getTodayISO());
  }

  function formatDueDate(isoDate) {
    if (!isoDate) return "";
    const today = getTodayISO();
    if (isoDate === today) return "Today";
    if (isoDate === getOffsetISO(1)) return "Tomorrow";
    if (isoDate === getOffsetISO(-1)) return "Yesterday";

    const [year, month, day] = isoDate.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    const currentYear = new Date().getFullYear();
    return parsed.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(year !== currentYear ? { year: "numeric" } : {}),
    });
  }

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  }

  function createSvg(pathNodes, width = 16, height = 16, viewBox = "0 0 24 24") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    for (const [tag, attrs] of pathNodes) {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
      svg.appendChild(el);
    }
    return svg;
  }

  /* ------------------------------------------------------------------------
     Storage
     ------------------------------------------------------------------------ */

  function sanitizeTask(raw) {
    if (!raw || typeof raw !== "object") return null;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 140) : "";
    if (!title) return null;

    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : generateId(),
      title,
      notes: typeof raw.notes === "string" ? raw.notes.trim().slice(0, 300) : "",
      priority: VALID_PRIORITIES.has(raw.priority) ? raw.priority : "medium",
      category: VALID_CATEGORIES.has(raw.category) ? raw.category : "personal",
      dueDate:
        typeof raw.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate)
          ? raw.dueDate
          : "",
      completed: Boolean(raw.completed),
      createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    };
  }

  function loadTasks() {
    try {
      const initialized = localStorage.getItem(INIT_KEY);
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map(sanitizeTask).filter(Boolean);
        }
      }

      if (!initialized) {
        // Seed friendly starter tasks only on the very first visit
        const starter = [
          {
            id: generateId(),
            title: "Plan your top priorities for today",
            notes: "Double-click any title or press the pencil icon to edit details.",
            priority: "high",
            category: "personal",
            dueDate: getTodayISO(),
            completed: false,
            createdAt: Date.now() - 2000,
          },
          {
            id: generateId(),
            title: "Push Clearlist project to GitHub",
            notes: "Include a clear README and verify responsive layout in Chrome.",
            priority: "medium",
            category: "study",
            dueDate: getOffsetISO(1),
            completed: false,
            createdAt: Date.now() - 1000,
          },
          {
            id: generateId(),
            title: "Explore dark mode and drag-to-reorder",
            notes: "",
            priority: "low",
            category: "work",
            dueDate: "",
            completed: true,
            createdAt: Date.now() - 3000,
          },
        ];
        localStorage.setItem(INIT_KEY, "1");
        localStorage.setItem(STORAGE_KEY, JSON.stringify(starter));
        return starter;
      }
    } catch (err) {
      console.warn("Could not read tasks from Local Storage:", err);
    }
    return [];
  }

  function saveTasks() {
    try {
      localStorage.setItem(INIT_KEY, "1");
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
    } catch (err) {
      console.warn("Could not save tasks to Local Storage:", err);
      showToast("Storage unavailable — changes won't persist after refresh.");
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors for theme preference
    }
  }

  function loadInitialTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") {
        applyTheme(saved);
        return;
      }
    } catch {
      // Ignore
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  /* ------------------------------------------------------------------------
     Toast Notification (with optional Undo)
     ------------------------------------------------------------------------ */

  function showToast(message, undoHandler = null) {
    clearTimeout(state.toastTimer);
    dom.toastMessage.textContent = message;
    state.lastUndo = undoHandler;

    if (undoHandler) {
      dom.toastAction.hidden = false;
    } else {
      dom.toastAction.hidden = true;
    }

    dom.toast.hidden = false;
    state.toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
      state.lastUndo = null;
    }, undoHandler ? 5500 : 3000);
  }

  /* ------------------------------------------------------------------------
     Filtering & Sorting
     ------------------------------------------------------------------------ */

  function canReorder() {
    return (
      state.sort === "manual" &&
      state.filter === "all" &&
      state.category === "all" &&
      state.search.trim() === ""
    );
  }

  function getVisibleTasks() {
    const query = state.search.trim().toLowerCase();

    const filtered = state.tasks.filter((task) => {
      if (state.filter === "active" && task.completed) return false;
      if (state.filter === "completed" && !task.completed) return false;
      if (state.category !== "all" && task.category !== state.category) return false;
      if (query) {
        const haystack = `${task.title} ${task.notes} ${task.category} ${task.priority}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    if (state.sort === "manual") {
      return filtered;
    }

    const sorted = filtered.slice();
    switch (state.sort) {
      case "newest":
        sorted.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case "due":
        sorted.sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          if (!a.dueDate && !b.dueDate) return b.createdAt - a.createdAt;
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return a.dueDate.localeCompare(b.dueDate);
        });
        break;
      case "priority":
        sorted.sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          return diff !== 0 ? diff : b.createdAt - a.createdAt;
        });
        break;
      case "alpha":
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      default:
        break;
    }
    return sorted;
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */

  function renderStats() {
    const total = state.tasks.length;
    const done = state.tasks.filter((t) => t.completed).length;
    const active = total - done;
    const overdue = state.tasks.filter(isOverdue).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    dom.statTotal.textContent = String(total);
    dom.statActive.textContent = String(active);
    dom.statDone.textContent = String(done);
    dom.statOverdue.textContent = String(overdue);
    dom.statOverdueWrap.hidden = overdue === 0;

    dom.countAll.textContent = String(total);
    dom.countActive.textContent = String(active);
    dom.countCompleted.textContent = String(done);

    dom.progressLabel.textContent = `${pct}% completed`;
    dom.progressTrack.setAttribute("aria-valuenow", String(pct));
    dom.progressFill.style.width = `${pct}%`;

    if (total === 0) {
      dom.progressSub.textContent = "Add a task to get started";
    } else if (done === total) {
      dom.progressSub.textContent = "Everything is checked off — nice work!";
    } else {
      dom.progressSub.textContent = `${active} remaining out of ${total} ${total === 1 ? "task" : "tasks"}`;
    }

    dom.clearCompletedBtn.disabled = done === 0;
  }

  function buildTaskElement(task, reorderEnabled) {
    const li = document.createElement("li");
    li.className = `task-item${task.completed ? " is-completed" : ""}`;
    li.dataset.id = task.id;
    li.draggable = reorderEnabled;

    // Drag handle
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "drag-handle";
    handle.disabled = !reorderEnabled;
    handle.setAttribute(
      "aria-label",
      reorderEnabled ? `Drag to reorder "${task.title}"` : "Reordering disabled while filtered or sorted"
    );
    handle.title = reorderEnabled ? "Drag to reorder" : "Clear filters and use Manual order to drag";
    handle.appendChild(
      createSvg(
        [
          ["circle", { cx: 9, cy: 6, r: 1 }],
          ["circle", { cx: 15, cy: 6, r: 1 }],
          ["circle", { cx: 9, cy: 12, r: 1 }],
          ["circle", { cx: 15, cy: 12, r: 1 }],
          ["circle", { cx: 9, cy: 18, r: 1 }],
          ["circle", { cx: 15, cy: 18, r: 1 }],
        ],
        15,
        15
      )
    );

    // Checkbox
    const checkLabel = document.createElement("label");
    checkLabel.className = "task-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", `Mark "${task.title}" as ${task.completed ? "active" : "completed"}`);
    checkbox.addEventListener("change", () => toggleTask(task.id));

    const checkVisual = document.createElement("span");
    checkVisual.className = "check-visual";
    const checkIcon = createSvg([["path", { d: "M5 12.5l4.2 4.2L19 7" }]], 13, 13);
    checkIcon.setAttribute("stroke-width", "3");
    checkVisual.appendChild(checkIcon);

    checkLabel.append(checkbox, checkVisual);

    // Body (title, notes, metadata badges)
    const body = document.createElement("div");
    body.className = "task-body";

    const title = document.createElement("p");
    title.className = "task-title";
    title.textContent = task.title;
    title.title = "Double-click to edit";
    title.addEventListener("dblclick", () => openEditModal(task.id));
    body.appendChild(title);

    if (task.notes) {
      const notes = document.createElement("p");
      notes.className = "task-notes";
      notes.textContent = task.notes;
      body.appendChild(notes);
    }

    const meta = document.createElement("div");
    meta.className = "task-meta";

    const prioBadge = document.createElement("span");
    prioBadge.className = `badge badge--${task.priority}`;
    const prioDot = document.createElement("span");
    prioDot.className = "badge-dot";
    prioDot.setAttribute("aria-hidden", "true");
    prioBadge.append(prioDot, document.createTextNode(capitalize(task.priority)));
    meta.appendChild(prioBadge);

    const catBadge = document.createElement("span");
    catBadge.className = "badge badge--category";
    catBadge.textContent = task.category;
    meta.appendChild(catBadge);

    if (task.dueDate) {
      const dueBadge = document.createElement("span");
      const overdue = isOverdue(task);
      const isToday = !task.completed && task.dueDate === getTodayISO();
      dueBadge.className = `badge badge--due${overdue ? " is-overdue" : ""}${isToday ? " is-today" : ""}`;
      dueBadge.appendChild(
        createSvg(
          [
            ["rect", { x: 3, y: 4, width: 18, height: 18, rx: 2 }],
            ["path", { d: "M16 2v4M8 2v4M3 10h18" }],
          ],
          11,
          11
        )
      );
      const dueText = overdue ? `Overdue · ${formatDueDate(task.dueDate)}` : formatDueDate(task.dueDate);
      dueBadge.appendChild(document.createTextNode(dueText));
      meta.appendChild(dueBadge);
    }

    body.appendChild(meta);

    // Edit & Delete buttons
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "action-btn";
    editBtn.setAttribute("aria-label", `Edit "${task.title}"`);
    editBtn.title = "Edit task";
    editBtn.appendChild(
      createSvg(
        [
          ["path", { d: "M12 20h9" }],
          ["path", { d: "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" }],
        ],
        15,
        15
      )
    );
    editBtn.addEventListener("click", () => openEditModal(task.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "action-btn action-btn--delete";
    deleteBtn.setAttribute("aria-label", `Delete "${task.title}"`);
    deleteBtn.title = "Delete task";
    deleteBtn.appendChild(
      createSvg(
        [
          ["path", { d: "M3 6h18" }],
          ["path", { d: "M8 6V4h8v2" }],
          ["path", { d: "M19 6l-1 14H6L5 6" }],
          ["path", { d: "M10 11v6M14 11v6" }],
        ],
        15,
        15
      )
    );
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    actions.append(editBtn, deleteBtn);

    // Drag-and-drop listeners (when in manual, unfiltered view)
    if (reorderEnabled) {
      li.addEventListener("dragstart", (event) => {
        state.draggedId = task.id;
        li.classList.add("is-dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
      });

      li.addEventListener("dragend", () => {
        state.draggedId = null;
        li.classList.remove("is-dragging");
        dom.taskList.querySelectorAll(".is-drag-over").forEach((el) => {
          el.classList.remove("is-drag-over");
        });
      });

      li.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (!state.draggedId || state.draggedId === task.id) return;
        event.dataTransfer.dropEffect = "move";
        li.classList.add("is-drag-over");
      });

      li.addEventListener("dragleave", () => {
        li.classList.remove("is-drag-over");
      });

      li.addEventListener("drop", (event) => {
        event.preventDefault();
        li.classList.remove("is-drag-over");
        const sourceId = state.draggedId || event.dataTransfer.getData("text/plain");
        if (sourceId && sourceId !== task.id) {
          reorderTasks(sourceId, task.id);
        }
      });
    }

    li.append(handle, checkLabel, body, actions);
    return li;
  }

  function renderTasks() {
    const visible = getVisibleTasks();
    const reorderEnabled = canReorder();

    dom.taskList.replaceChildren();
    dom.dragHint.hidden = !(reorderEnabled && visible.length > 1);

    if (visible.length === 0) {
      dom.emptyState.hidden = false;
      const hasActiveFilters =
        state.filter !== "all" || state.category !== "all" || state.search.trim() !== "";

      if (state.tasks.length === 0) {
        dom.emptyTitle.textContent = "Your list is clear";
        dom.emptyDesc.textContent = "Add your first task above to plan out your day.";
        dom.resetFiltersBtn.hidden = true;
      } else if (hasActiveFilters) {
        dom.emptyTitle.textContent = "No matching tasks";
        dom.emptyDesc.textContent = "Try adjusting your search query, category, or status filter.";
        dom.resetFiltersBtn.hidden = false;
      }
      return;
    }

    dom.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    for (const task of visible) {
      fragment.appendChild(buildTaskElement(task, reorderEnabled));
    }
    dom.taskList.appendChild(fragment);
  }

  function renderFilterTabs() {
    for (const tab of dom.filterTabs) {
      const active = tab.dataset.filter === state.filter;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    }
  }

  function render() {
    renderStats();
    renderFilterTabs();
    renderTasks();
  }

  /* ------------------------------------------------------------------------
     Task Mutations
     ------------------------------------------------------------------------ */

  function addTask({ title, notes, priority, category, dueDate }) {
    const task = {
      id: generateId(),
      title: title.trim(),
      notes: notes.trim(),
      priority: VALID_PRIORITIES.has(priority) ? priority : "medium",
      category: VALID_CATEGORIES.has(category) ? category : "personal",
      dueDate: dueDate || "",
      completed: false,
      createdAt: Date.now(),
    };

    state.tasks.unshift(task);
    if (state.filter === "completed") {
      state.filter = "all";
    }
    saveTasks();
    render();
    showToast("Task added.");
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    saveTasks();
    render();
  }

  function updateTask(id, updates) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.title = updates.title.trim();
    task.notes = updates.notes.trim();
    task.priority = VALID_PRIORITIES.has(updates.priority) ? updates.priority : task.priority;
    task.category = VALID_CATEGORIES.has(updates.category) ? updates.category : task.category;
    task.dueDate = updates.dueDate || "";
    saveTasks();
    render();
    showToast("Task updated.");
  }

  function deleteTask(id) {
    const index = state.tasks.findIndex((t) => t.id === id);
    if (index === -1) return;
    const [removed] = state.tasks.splice(index, 1);
    saveTasks();
    render();

    showToast(`Deleted "${removed.title.slice(0, 28)}${removed.title.length > 28 ? "…" : ""}"`, () => {
      state.tasks.splice(Math.min(index, state.tasks.length), 0, removed);
      saveTasks();
      render();
    });
  }

  function clearCompleted() {
    const previous = state.tasks.slice();
    const completedCount = previous.filter((t) => t.completed).length;
    if (completedCount === 0) return;

    state.tasks = previous.filter((t) => !t.completed);
    saveTasks();
    render();

    showToast(
      `Cleared ${completedCount} completed ${completedCount === 1 ? "task" : "tasks"}.`,
      () => {
        state.tasks = previous;
        saveTasks();
        render();
      }
    );
  }

  function reorderTasks(sourceId, targetId) {
    const fromIndex = state.tasks.findIndex((t) => t.id === sourceId);
    const toIndex = state.tasks.findIndex((t) => t.id === targetId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

    const [moved] = state.tasks.splice(fromIndex, 1);
    state.tasks.splice(toIndex, 0, moved);
    saveTasks();
    render();
  }

  function exportTasksAsJson() {
    const payload = JSON.stringify(state.tasks, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clearlist-tasks-${getTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported tasks to JSON.");
  }

  /* ------------------------------------------------------------------------
     Edit Modal
     ------------------------------------------------------------------------ */

  function openEditModal(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    state.editingId = id;
    state.lastFocusedElement = document.activeElement;

    dom.editTitle.value = task.title;
    dom.editPriority.value = task.priority;
    dom.editCategory.value = task.category;
    dom.editDueDate.value = task.dueDate;
    dom.editNotes.value = task.notes;
    dom.editTitleError.hidden = true;
    dom.editTitleError.textContent = "";

    dom.editModal.hidden = false;
    dom.editTitle.focus();
    dom.editTitle.select();
  }

  function closeEditModal() {
    if (dom.editModal.hidden) return;
    dom.editModal.hidden = true;
    state.editingId = null;

    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
    state.lastFocusedElement = null;
  }

  /* ------------------------------------------------------------------------
     Event Wiring
     ------------------------------------------------------------------------ */

  function bindEvents() {
    // Theme toggle
    dom.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });

    // Notes drawer toggle in composer
    dom.toggleNotesBtn.addEventListener("click", () => {
      const expanded = dom.toggleNotesBtn.getAttribute("aria-expanded") === "true";
      dom.toggleNotesBtn.setAttribute("aria-expanded", String(!expanded));
      dom.composerNotesWrap.hidden = expanded;
      dom.toggleNotesBtn.textContent = expanded ? "+ Add note" : "− Hide note";
      if (!expanded) dom.taskNotes.focus();
    });

    // Clear validation error on input
    dom.taskTitle.addEventListener("input", () => {
      if (!dom.titleError.hidden && dom.taskTitle.value.trim()) {
        dom.titleError.hidden = true;
      }
    });

    // Add task form
    dom.taskForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = dom.taskTitle.value.trim();

      if (!title) {
        dom.titleError.textContent = "Please enter a task title before adding.";
        dom.titleError.hidden = false;
        dom.taskTitle.focus();
        return;
      }

      dom.titleError.hidden = true;
      addTask({
        title,
        notes: dom.taskNotes.value,
        priority: dom.taskPriority.value,
        category: dom.taskCategory.value,
        dueDate: dom.taskDueDate.value,
      });

      dom.taskForm.reset();
      dom.taskPriority.value = "medium";
      dom.taskCategory.value = "personal";
      dom.composerNotesWrap.hidden = true;
      dom.toggleNotesBtn.setAttribute("aria-expanded", "false");
      dom.toggleNotesBtn.textContent = "+ Add note";
      dom.taskTitle.focus();
    });

    // Filter tabs
    for (const tab of dom.filterTabs) {
      tab.addEventListener("click", () => {
        state.filter = tab.dataset.filter;
        render();
      });
    }

    // Search, category, sort
    dom.searchInput.addEventListener("input", () => {
      state.search = dom.searchInput.value;
      renderTasks();
    });

    dom.categoryFilter.addEventListener("change", () => {
      state.category = dom.categoryFilter.value;
      renderTasks();
    });

    dom.sortSelect.addEventListener("change", () => {
      state.sort = dom.sortSelect.value;
      renderTasks();
    });

    // Reset filters from empty state
    dom.resetFiltersBtn.addEventListener("click", () => {
      state.filter = "all";
      state.category = "all";
      state.search = "";
      dom.searchInput.value = "";
      dom.categoryFilter.value = "all";
      render();
    });

    // Footer actions
    dom.exportBtn.addEventListener("click", exportTasksAsJson);
    dom.clearCompletedBtn.addEventListener("click", clearCompleted);

    // Toast undo action
    dom.toastAction.addEventListener("click", () => {
      if (typeof state.lastUndo === "function") {
        const fn = state.lastUndo;
        state.lastUndo = null;
        clearTimeout(state.toastTimer);
        dom.toast.hidden = true;
        fn();
      }
    });

    // Modal controls
    dom.closeModalBtn.addEventListener("click", closeEditModal);
    dom.cancelEditBtn.addEventListener("click", closeEditModal);
    dom.editModal.addEventListener("click", (event) => {
      if (event.target === dom.editModal) closeEditModal();
    });

    dom.editTitle.addEventListener("input", () => {
      if (!dom.editTitleError.hidden && dom.editTitle.value.trim()) {
        dom.editTitleError.hidden = true;
      }
    });

    dom.editForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = dom.editTitle.value.trim();
      if (!title) {
        dom.editTitleError.textContent = "Task title cannot be empty.";
        dom.editTitleError.hidden = false;
        dom.editTitle.focus();
        return;
      }

      if (state.editingId) {
        updateTask(state.editingId, {
          title,
          notes: dom.editNotes.value,
          priority: dom.editPriority.value,
          category: dom.editCategory.value,
          dueDate: dom.editDueDate.value,
        });
      }
      closeEditModal();
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !dom.editModal.hidden) {
        closeEditModal();
        return;
      }

      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (isTyping || !dom.editModal.hidden) return;

      if (event.key === "/") {
        event.preventDefault();
        dom.searchInput.focus();
      } else if (event.key.toLowerCase() === "n" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        dom.taskTitle.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */

  function init() {
    loadInitialTheme();
    dom.currentDate.textContent = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });

    state.tasks = loadTasks();
    bindEvents();
    render();
  }

  init();
})();

# Clearlist — Interactive To-Do List

A clean, responsive, zero-dependency To-Do List web application built with pure **HTML**, **CSS**, and **JavaScript**. All tasks and preferences are saved automatically in the browser's **Local Storage**, so your list stays intact across refreshes.

## Features

- **Full CRUD Task Management** — Add, display, edit (pencil button or double-click a title), complete, and delete tasks.
- **Local Storage Persistence** — Tasks and light/dark theme preferences persist automatically across browser refreshes.
- **Undo Support** — Accidental single-task deletions or "Clear completed" actions include a quick **Undo** toast notification.
- **Task Details** — Assign priority (`High`, `Medium`, `Low`), category (`Personal`, `Work`, `Study`, `Health`), due dates with overdue detection, and optional notes.
- **Search, Filter & Sort** — Filter by status (`All`, `Active`, `Completed`), filter by category, search live across titles and notes, and sort by manual order, newest, due date, priority, or A–Z.
- **Drag-and-Drop Reordering** — Drag tasks by their grip handle to reorder them when viewing all tasks in manual order.
- **Progress Overview** — Live completion percentage bar plus total, active, completed, and overdue counts.
- **Light & Dark Themes** — Follows system preference on first load and lets you toggle anytime.
- **JSON Export** — Download a backup of your tasks as a `.json` file.
- **Accessible & Responsive** — Semantic HTML, keyboard shortcuts (`N` to add, `/` to search, `Escape` to close edit modal), visible focus outlines, and mobile-friendly layout.

## Project Structure

```text
.
├── index.html   # Semantic markup and edit modal
├── styles.css   # Design tokens, light/dark themes, and responsive layout
├── app.js       # State management, CRUD, filtering, drag-and-drop, Local Storage
└── README.md    # Documentation
```

## Repository & Live Demo

- **GitHub Repository:** https://github.com/preethi-0809/to-do-list
- **GitHub Pages (once enabled):** https://preethi-0809.github.io/to-do-list/

## How to Run Locally

1. Clone or download this repository and open the folder in **VS Code**.
2. Open `index.html` directly in **Google Chrome** (double-click the file or drag it into Chrome), **or** use the VS Code *Live Server* extension for auto-reload.
3. No installation, build step, or backend server is required.

## Publishing Checklist

- Enable **GitHub Pages** in repository **Settings → Pages** (`main` branch, `/ (root)` folder) if you'd like a live demo URL.
- Take a screenshot or short screen recording of adding, completing, editing, filtering, and refreshing tasks, then share it in your LinkedIn post alongside your repository link.
- Submit both your GitHub repository link and LinkedIn post link on your dashboard.


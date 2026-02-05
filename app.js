// ============================================================
// app.js
// Main application logic.
// Responsibilities:
//   1. Register the Service Worker
//   2. Load & display a random motivational quote
//   3. Handle the Add-Task form (validate → save to IndexedDB)
//   4. Render the task list with correct deadline colours
//   5. Wire up Delete & Complete buttons
//   6. Show / hide the offline banner
// ============================================================

// ── 1. REGISTER THE SERVICE WORKER ──────────────────────────
// This must run before anything else so caching starts ASAP.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./service-worker.js")
    .then((reg) => console.log("[SW] Registered, scope:", reg.scope))
    .catch((err) => console.error("[SW] Failed to register:", err));
}

// ── 2. MOTIVATIONAL QUOTE ────────────────────────────────────
// Fetch quotes.json (served from cache when offline thanks to SW).
// Pick one at random and drop it into the DOM.
async function loadQuote() {
  try {
    const response = await fetch("./quotes.json");
    const quotes   = await response.json();
    const pick     = quotes[Math.floor(Math.random() * quotes.length)];
    document.getElementById("quote-text").textContent   = `"${pick.text}"`;
    document.getElementById("quote-author").textContent = `— ${pick.author}`;
  } catch (err) {
    // Fallback if fetch fails for any reason
    document.getElementById("quote-text").textContent   = '"Stay hungry, stay foolish."';
    document.getElementById("quote-author").textContent = "— Steve Jobs";
    console.warn("[Quote] Using fallback quote:", err);
  }
}

// ── 3. ADD A TASK ────────────────────────────────────────────
// Called when the user clicks the "Add Task" button.
async function handleAddTask() {
  // Grab values from the form inputs
  const descInput    = document.getElementById("task-desc");
  const deadlineInput = document.getElementById("task-deadline");
  const desc     = descInput.value.trim();
  const deadline = deadlineInput.value;       // "YYYY-MM-DD" string

  // --- Validation ---
  if (!desc) {
    alert("Please enter a task description.");
    return;
  }
  if (!deadline) {
    alert("Please pick a deadline date.");
    return;
  }

  // --- Save to IndexedDB ---
  const task = {
    description: desc,
    deadline: deadline,
    completed: false
  };
  await addTask(task);            // addTask is defined in db.js

  // --- Clear the inputs ---
  descInput.value    = "";
  deadlineInput.value = "";

  // --- Re-render the list so the new task shows up ---
  await renderTasks();
}

// ── 4. RENDER THE TASK LIST ──────────────────────────────────
// Fetches every task from IndexedDB and builds the HTML.
async function renderTasks() {
  const tasks    = await getAllTasks();   // from db.js
  const listEl   = document.getElementById("task-list");
  listEl.innerHTML = "";                  // clear old items

  if (tasks.length === 0) {
    listEl.innerHTML = '<p class="empty-msg">No tasks yet. Add one above! ✨</p>';
    return;
  }

  tasks.forEach((task) => {
    const li = document.createElement("li");
    li.className = "task-item";

    // --- Determine the deadline colour class ---
    const colorClass = getDeadlineClass(task.deadline);
    li.classList.add(colorClass);

    // If completed, add the "done" style
    if (task.completed) {
      li.classList.add("completed");
    }

    // --- Build the inner HTML of the task card ---
    li.innerHTML = `
      <div class="task-info">
        <span class="task-desc">${escapeHtml(task.description)}</span>
        <span class="task-deadline">📅 Due: ${formatDate(task.deadline)}</span>
        <span class="deadline-label ${colorClass}">${getDeadlineLabel(task.deadline)}</span>
      </div>
      <div class="task-actions">
        <button class="btn-complete" data-id="${task.id}" title="Mark complete">
          ${task.completed ? "↩ Undo" : "✔ Done"}
        </button>
        <button class="btn-delete" data-id="${task.id}" title="Delete task">🗑</button>
      </div>
    `;

    listEl.appendChild(li);
  });

  // --- Attach event listeners to the freshly created buttons ---
  attachTaskListeners();
}

// ── 5. BUTTON LISTENERS (Complete & Delete) ─────────────────
function attachTaskListeners() {
  // Complete buttons
  document.querySelectorAll(".btn-complete").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      await toggleComplete(id);   // from db.js
      await renderTasks();        // refresh
    });
  });

  // Delete buttons
  document.querySelectorAll(".btn-delete").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      await removeTask(id);       // from db.js
      await renderTasks();        // refresh
    });
  });
}

// ── 6. ONLINE / OFFLINE INDICATOR ────────────────────────────
// The banner is always in the DOM; we just toggle its visibility.
function updateOnlineStatus() {
  const banner = document.getElementById("offline-banner");
  if (navigator.onLine) {
    banner.classList.add("hidden");
  } else {
    banner.classList.remove("hidden");
  }
}

// Listen for network status changes
window.addEventListener("online",  updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);

// ── HELPERS ──────────────────────────────────────────────────

// Returns a CSS class name based on how far away the deadline is.
//   "yellow"  → deadline is within 7 days (but not yet passed)
//   "orange"  → deadline is within 3 days
//   "red"     → deadline has passed
//   "green"   → deadline is far away (default / no highlight)
function getDeadlineClass(deadlineStr) {
  const now      = new Date();
  now.setHours(0, 0, 0, 0);                        // strip time
  const deadline = new Date(deadlineStr + "T00:00:00"); // local midnight
  const diffDays = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0)  return "red";    // already passed
  if (diffDays < 3)  return "orange"; // less than 3 days
  if (diffDays <= 7) return "yellow"; // within a week
  return "green";                     // plenty of time
}

// Human-friendly label for the deadline status badge
function getDeadlineLabel(deadlineStr) {
  const now      = new Date();
  now.setHours(0, 0, 0, 0);
  const deadline = new Date(deadlineStr + "T00:00:00");
  const diffDays = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0)  return "🔴 Deadline passed";
  if (diffDays === 0) return "🔴 Due today!";
  if (diffDays < 3)  return "🟠 Due very soon";
  if (diffDays <= 7) return "🟡 Due this week";
  return "🟢 On track";
}

// "2025-03-15" → "March 15, 2025"
function formatDate(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

// Prevent XSS: escape user-supplied strings before injecting into HTML
function escapeHtml(str) {
  const div = document.createElement("div");
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// ── BOOT ─────────────────────────────────────────────────────
// Everything starts here when the DOM is ready.
document.addEventListener("DOMContentLoaded", () => {
  // Initial online/offline check
  updateOnlineStatus();

  // Load a random quote
  loadQuote();

  // Render any existing tasks from IndexedDB
  renderTasks();

  // Wire the "Add Task" button
  document.getElementById("btn-add").addEventListener("click", handleAddTask);

  // "New Quote" button — just reloads a different random quote
  document.getElementById("btn-new-quote").addEventListener("click", loadQuote);
});

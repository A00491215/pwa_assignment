// ============================================================
// db.js
// Thin wrapper around the native IndexedDB API.
// Every function returns a Promise so we can use async/await
// in the rest of the app.
// ============================================================

const DB_NAME    = "taskflow-db";   // database file name
const DB_VERSION = 1;               // bump this number if you change the schema
const STORE_NAME = "tasks";         // the object store (≈ table) name

// ── Helper: open (or create) the database ─────────────────────
// We call this before every operation.  IndexedDB keeps the
// connection open, but opening is cheap and keeps the code simple.
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    // Fires the FIRST time the DB is created or when version bumps
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      // Create our "tasks" store if it doesn't exist yet
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        // autoIncrement gives each task a unique numeric id automatically
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
        console.log("[DB] Created object store:", STORE_NAME);
      }
    };

    request.onsuccess  = () => resolve(request.result);
    request.onerror    = () => reject(request.error);
  });
}

// ── ADD a new task ────────────────────────────────────────────
// taskData = { description: "...", deadline: "2025-..." }
// Returns the auto-generated numeric id of the new task.
async function addTask(taskData) {
  const db    = await openDB();
  return new Promise((resolve, reject) => {
    const tx    = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req   = store.add(taskData);       // .add() fails if key exists
    req.onsuccess = () => {
      console.log("[DB] Task added, id =", req.result);
      resolve(req.result);                   // the new id
    };
    req.onerror   = () => reject(req.error);
  });
}

// ── GET all tasks ─────────────────────────────────────────────
// Returns an array of every task object in the store.
async function getAllTasks() {
  const db    = await openDB();
  return new Promise((resolve, reject) => {
    const tx    = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req   = store.getAll();
    req.onsuccess = () => resolve(req.result);  // array of objects
    req.onerror   = () => reject(req.error);
  });
}

// ── DELETE a task by id ───────────────────────────────────────
// Returns true on success, false on failure.
async function removeTask(id) {
  const db    = await openDB();
  return new Promise((resolve, reject) => {
    const tx    = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req   = store.delete(id);
    req.onsuccess = () => {
      console.log("[DB] Task removed, id =", id);
      resolve(true);
    };
    req.onerror = () => {
      console.error("[DB] Failed to remove task:", req.error);
      resolve(false);
    };
  });
}

// ── MARK a task as completed (toggle) ─────────────────────────
// Fetches the task, flips `completed`, then puts it back.
async function toggleComplete(id) {
  const db    = await openDB();
  return new Promise((resolve, reject) => {
    const tx    = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);

    getReq.onsuccess = () => {
      const task = getReq.result;
      if (!task) return resolve(null);       // task not found
      task.completed = !task.completed;      // flip the flag
      const putReq = store.put(task);        // save it back
      putReq.onsuccess = () => resolve(task);
      putReq.onerror   = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

const firebaseConfig = {
    apiKey: "AIzaSyBZINWJcrTkMGZSBBQrWXqOt28GTjnu1oU",
    authDomain: "pro-planner-60e6b.firebaseapp.com",
    projectId: "pro-planner-60e6b",
    storageBucket: "pro-planner-60e6b.firebasestorage.app",
    messagingSenderId: "333738470107",
    appId: "1:333738470107:web:12c85823447903a758fafe",
    databaseURL: "https://pro-planner-60e6b-default-rtdb.firebaseio.com/"
};

const firebaseAvailable = typeof firebase !== 'undefined';
if (firebaseAvailable && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const auth = firebaseAvailable ? firebase.auth() : null;
const db = firebaseAvailable ? firebase.database() : null;
const provider = firebaseAvailable ? new firebase.auth.GoogleAuthProvider() : null;
let currentUser = null;
let syncDebounceTimer = null;
let isApplyingRemoteData = false;
let deferredInstallPrompt = null;
let lastFocusedElement = null;
let currentDayNoteDate = null;
let undoAction = null;

function toTitleCase(str) {
    if (!str) return "";
    return str.toLowerCase().split(/\s+/).map(word => {
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

const UI_ICONS = {
    repeat: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"></path><path d="M3 11v-1a4 4 0 0 1 4-4h14"></path><path d="m7 22-4-4 4-4"></path><path d="M21 13v1a4 4 0 0 1-4 4H3"></path></svg>',
    clock: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
    clockBtn: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
    plus: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>',
    x: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    xSm: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>',
    subtask: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 10 20 15 15 20"></polyline><path d="M4 4v7a4 4 0 0 0 4 4h12"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>',
    note: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path><path d="M10 9H8"></path><path d="M16 13H8"></path></svg>',
    lock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
    unlock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>',
    trophy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>',
    trophyLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>',
    targetLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>',
    folder: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path></svg>',
    alertCircle: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="8" y2="12"></line><line x1="12" x2="12.01" y1="16" y2="16"></line></svg>',
    infoLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="16" y2="12"></line><line x1="12" x2="12.01" y1="8" y2="8"></line></svg>',
    checkLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg>',
    warnLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" x2="12" y1="9" y2="13"></line><line x1="12" x2="12.01" y1="17" y2="17"></line></svg>',
    bellLg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg>',
    trashLg: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" x2="10" y1="11" y2="17"></line><line x1="14" x2="14" y1="11" y2="17"></line></svg>',
    dragLines: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="9" x2="19" y2="9"></line><line x1="5" y1="15" x2="19" y2="15"></line></svg>'
};

let activeDialogResolver = null;

function resolveAppDialog(result) {
    const modal = document.getElementById('appDialogModal');
    const resolver = activeDialogResolver;
    activeDialogResolver = null;
    if (modal) {
        modal.classList.remove('show');
        setTimeout(() => { modal.style.display = 'none'; }, 220);
    }
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        setTimeout(() => { try { lastFocusedElement.focus(); } catch (_) {} }, 40);
    }
    if (typeof resolver === 'function') resolver(Boolean(result));
}

function showAppDialog({ title = 'Notice', message = '', tone = 'info', icon = null, confirmText = 'OK', cancelText = 'Cancel', showCancel = false } = {}) {
    if (activeDialogResolver) resolveAppDialog(false);
    let modal = document.getElementById('appDialogModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'appDialogModal';
        modal.className = 'modal-overlay app-dialog-overlay';
        modal.innerHTML = `
            <div class="modal-card app-dialog-card" id="appDialogCard" role="alertdialog" aria-modal="true" aria-labelledby="appDialogTitle" aria-describedby="appDialogMessage">
                <div class="dialog-icon-ring" id="appDialogIcon"></div>
                <h2 id="appDialogTitle"></h2>
                <p id="appDialogMessage" class="app-dialog-message"></p>
                <div class="app-dialog-actions">
                    <button class="action-btn" id="appDialogCancelBtn" type="button"></button>
                    <button class="add-btn app-dialog-confirm" id="appDialogConfirmBtn" type="button"></button>
                </div>
            </div>
        `;
        modal.addEventListener('click', (event) => {
            if (event.target === modal && !document.getElementById('appDialogCancelBtn').classList.contains('hidden')) {
                resolveAppDialog(false);
            } else if (event.target === modal) {
                resolveAppDialog(true);
            }
        });
        document.body.appendChild(modal);
    }
    const card = document.getElementById('appDialogCard');
    const iconEl = document.getElementById('appDialogIcon');
    const titleEl = document.getElementById('appDialogTitle');
    const msgEl = document.getElementById('appDialogMessage');
    const cancelBtn = document.getElementById('appDialogCancelBtn');
    const confirmBtn = document.getElementById('appDialogConfirmBtn');

    card.className = `modal-card app-dialog-card tone-${tone}`;
    const defaultIcons = {
        info: UI_ICONS.infoLg,
        success: UI_ICONS.checkLg,
        warn: UI_ICONS.warnLg,
        danger: UI_ICONS.trashLg,
        error: UI_ICONS.warnLg
    };
    iconEl.innerHTML = icon || defaultIcons[tone] || UI_ICONS.infoLg;
    titleEl.innerText = title;
    msgEl.innerText = message;
    cancelBtn.innerText = cancelText;
    cancelBtn.classList.toggle('hidden', !showCancel);
    confirmBtn.innerText = confirmText;

    cancelBtn.onclick = () => resolveAppDialog(false);
    confirmBtn.onclick = () => resolveAppDialog(true);

    lastFocusedElement = document.activeElement;
    modal.style.display = 'flex';
    void modal.offsetWidth;
    modal.classList.add('show');
    setTimeout(() => confirmBtn.focus(), 40);

    return new Promise((resolve) => {
        activeDialogResolver = resolve;
    });
}

function showAppAlert(title, message, tone = 'info', confirmText = 'OK', icon = null) {
    return showAppDialog({ title, message, tone, icon, confirmText, showCancel: false });
}

function showAppConfirm(title, message, { tone = 'danger', confirmText = 'Confirm', cancelText = 'Cancel', icon = null } = {}) {
    return showAppDialog({ title, message, tone, icon, confirmText, cancelText, showCancel: true });
}

function stripHabitPrefix(text) {
    return String(text ?? '').replace(/^🔄\s*/, '');
}

function formatDayHeading(dateStr) {
    const d = parseLocalDate(dateStr);
    if (Number.isNaN(d.getTime())) return { main: dateStr, weekday: '' };
    return {
        weekday: d.toLocaleDateString('en-US', { weekday: 'long' }),
        main: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    };
}

function runConfetti(options) {
    if (typeof confetti === 'function') confetti(options);
}

function showToast(title, message, type = 'info', timeout = 3500) {
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<strong>${escapeHTML(title)}</strong><span>${escapeHTML(message)}</span>`;
    region.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 200);
    }, timeout);
}

function notifyUser(title, message, type = 'info', timeout = 3500) {
    showToast(title, message, type, timeout);
}

function dateKeyFromLocal(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getDailyScore(dateStr) {
    const tasks = dailyData[dateStr] || [];
    if (tasks.length === 0) return null;

    let dailyPercent = 0;
    const weightPerTask = 100 / tasks.length;
    tasks.forEach(task => {
        if (task.subtasks && task.subtasks.length > 0) {
            const doneSubtasks = task.subtasks.filter(st => st.done).length;
            dailyPercent += (doneSubtasks / task.subtasks.length) * weightPerTask;
        } else if (task.done) {
            dailyPercent += weightPerTask;
        }
    });

    return Math.round(dailyPercent);
}

function normalizeTaskLabel(text) {
    return String(text || '')
        .replace(/^❌\s*missed:\s*/i, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

function getNextDateKey(dateStr) {
    const next = parseLocalDate(dateStr);
    if (Number.isNaN(next.getTime())) return dateStr;
    next.setDate(next.getDate() + 1);
    return dateKeyFromLocal(next);
}

function cloneTaskForRollover(task) {
    const clone = {
        text: task.text,
        priority: 'prio-high',
        done: false,
        stCollapsed: task.stCollapsed || false,
        rolledFrom: task.rolledFrom || null
    };
    if (task.startTime) clone.startTime = task.startTime;
    if (task.endTime) clone.endTime = task.endTime;
    if (task.note) clone.note = task.note;
    if (task.recurringId) clone.recurringId = task.recurringId;
    if (task.subtasks && task.subtasks.length > 0) {
        const pendingSubtasks = task.subtasks.filter(st => !st.done);
        if (pendingSubtasks.length > 0) {
            clone.subtasks = pendingSubtasks.map(st => ({ text: st.text, done: false }));
        }
    }
    return clone;
}

function mergeTaskFields(target, incoming) {
    const priorityRank = { 'prio-high': 3, 'prio-med': 2, 'prio-low': 1 };
    if ((priorityRank[incoming.priority] || 0) > (priorityRank[target.priority] || 0)) target.priority = incoming.priority;
    if (!target.startTime && incoming.startTime) target.startTime = incoming.startTime;
    if (!target.endTime && incoming.endTime) target.endTime = incoming.endTime;
    if (!target.note && incoming.note) target.note = incoming.note;
    if (!target.recurringId && incoming.recurringId) target.recurringId = incoming.recurringId;
    target.rolledOver = Boolean(target.rolledOver || incoming.rolledOver);
    target.dismissed = Boolean(target.dismissed && incoming.dismissed);

    const mergedSubtasks = [];
    const seenSubtasks = new Map();
    [...safeArray(target.subtasks), ...safeArray(incoming.subtasks)].forEach(st => {
        const key = normalizeTaskLabel(st.text);
        if (!key) return;
        if (seenSubtasks.has(key)) {
            const existing = mergedSubtasks[seenSubtasks.get(key)];
            existing.done = Boolean(existing.done || st.done);
        } else {
            seenSubtasks.set(key, mergedSubtasks.length);
            mergedSubtasks.push({ text: st.text, done: Boolean(st.done) });
        }
    });
    if (mergedSubtasks.length > 0) {
        target.subtasks = mergedSubtasks;
        target.done = mergedSubtasks.every(st => st.done);
    } else {
        target.done = Boolean(target.done || incoming.done);
        delete target.subtasks;
    }
}

function normalizeDuplicateTasks(date) {
    if (!dailyData[date]) return false;
    const merged = [];
    const seen = new Map();
    let changed = false;
    dailyData[date].forEach(task => {
        const key = normalizeTaskLabel(task.text);
        if (!key) return;
        if (seen.has(key)) {
            mergeTaskFields(merged[seen.get(key)], task);
            changed = true;
        } else {
            seen.set(key, merged.length);
            merged.push(task);
        }
    });
    if (changed || merged.length !== dailyData[date].length) dailyData[date] = merged;
    return changed;
}

function mergeTaskIntoDate(date, task) {
    if (!dailyData[date]) dailyData[date] = [];
    const key = normalizeTaskLabel(task.text);
    const existingIndex = dailyData[date].findIndex(t => normalizeTaskLabel(t.text) === key);
    if (existingIndex >= 0) {
        mergeTaskFields(dailyData[date][existingIndex], task);
        return true;
    }
    dailyData[date].push(task);
    return true;
}

function addHabitTasksForDate(dateStr) {
    if (!dailyData[dateStr]) dailyData[dateStr] = [];
    let changed = false;
    habitBlueprint.forEach(habit => {
        if (!dailyData[dateStr].some(task => task.text === habit.text)) {
            const task = { text: habit.text, priority: 'prio-med', done: false };
            if (habit.startTime) task.startTime = habit.startTime;
            if (habit.endTime) task.endTime = habit.endTime;
            dailyData[dateStr].push(task);
            changed = true;
        }
    });
    return changed;
}

function safeNumber(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function clampNumber(value, min, max, fallback) {
    const number = safeNumber(value, fallback);
    return Math.min(max, Math.max(min, number));
}

function parseLocalDate(dateStr) {
    if (typeof dateStr !== 'string') return new Date(NaN);
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return new Date(NaN);
    return new Date(year, month - 1, day);
}

function safeReadJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed ?? fallback;
    } catch (error) {
        console.warn(`Ignoring corrupted localStorage key: ${key}`, error);
        return fallback;
    }
}

function safeArray(value) {
    return Array.isArray(value) ? value : [];
}

function safeObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeStoredJSON(value, fallback) {
    if (typeof value === 'string') {
        try {
            JSON.parse(value);
            return value;
        } catch (error) {
            return fallback;
        }
    }
    try {
        return JSON.stringify(value ?? JSON.parse(fallback));
    } catch (error) {
        return fallback;
    }
}

function getGoals(type) {
    return safeArray(safeReadJSON(type, []));
}

if (auth) auth.onAuthStateChanged(async (user) => {
    const btn = document.getElementById('authBtnModal');
    const status = document.getElementById('syncStatus');
    if (user) {
        currentUser = user;
        if(btn) {
            btn.innerHTML = `${UI_ICONS.unlock}<span>Logout</span>`;
            btn.style.background = 'var(--done-green)';
            btn.style.color = '#09090b';
            btn.style.borderColor = 'transparent';
        }
        if(status) {
            status.innerText = `Synced as ${user.email}`;
            status.style.color = 'var(--done-green)';
        }
        await loadDataFromFirebase();
    } else {
        currentUser = null;
        if(btn) {
            btn.innerHTML = `${UI_ICONS.lock}<span>Login with Google</span>`;
            btn.style.background = '';
            btn.style.color = '';
            btn.style.borderColor = '';
        }
        if(status) {
            status.innerText = 'Sync is paused.';
            status.style.color = '';
        }
    }
});

function toggleAuth() {
    if (!auth || !provider) {
        showAppAlert('Cloud Sync Unavailable', 'Cloud sync is unavailable offline. Your planner still works locally.', 'warn');
        return;
    }
    if (window.location.protocol === 'file:') {
        showAppAlert('Google Login Error', "Google Login doesn't work on 'file://' links. Open it on GitHub Pages, Netlify, Vercel, or Live Server.", 'error');
        return;
    }
    if (currentUser) {
        auth.signOut().then(() => showAppAlert('Logged Out', 'Cloud sync is now paused.', 'info'));
    } else {
        auth.signInWithPopup(provider).catch(error => {
            showAppAlert('Login Blocked', error.message, 'error');
        });
    }
}

async function syncToFirebase() {
    if (!currentUser || !db || isApplyingRemoteData) return; 
    try {
        const payload = {
            dailyData: JSON.stringify(dailyData),
            dailyNotes: JSON.stringify(dailyNotes),
            reports: JSON.stringify(reports),
            trackedExams: JSON.stringify(trackedExams),
            examCategories: localStorage.getItem('vibeExamCategories') || '[]',
            habits: JSON.stringify(habitBlueprint),
            recurringTasks: JSON.stringify(recurringTasks),
            templates: JSON.stringify(plannerTemplates),
            focusLog: JSON.stringify(focusLog),
            settings: JSON.stringify(settings),
            monthGoals: localStorage.getItem('month') || '[]',
            yearGoals: localStorage.getItem('year') || '[]',
            updatedAt: new Date().toISOString()
        };
        await db.ref('plannerUsers/' + currentUser.uid).set(payload);
    } catch (error) { console.error("Error syncing to Firebase:", error); }
}

function scheduleSyncToFirebase() {
    if (!currentUser || !db || isApplyingRemoteData) return;
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(syncToFirebase, 600);
}

async function loadDataFromFirebase() {
    if (!currentUser || !db) return;
    try {
        const snapshot = await db.ref('plannerUsers/' + currentUser.uid).once('value');
        if (!snapshot.exists()) return;

        const data = snapshot.val() || {};
        const fieldMap = {
            dailyData: 'vibeProFinal',
            dailyNotes: 'vibeDailyNotes',
            reports: 'vibeReports',
            trackedExams: 'vibeExams',
            examCategories: 'vibeExamCategories',
            habits: 'vibeHabits',
            recurringTasks: 'vibeRecurringTasks',
            templates: 'vibeTemplates',
            focusLog: 'vibeFocusLog',
            settings: 'vibeSettings',
            monthGoals: 'month',
            yearGoals: 'year'
        };

        let changed = false;
        isApplyingRemoteData = true;
        Object.entries(fieldMap).forEach(([remoteKey, localKey]) => {
            if (!Object.prototype.hasOwnProperty.call(data, remoteKey)) return;
            const fallback = localKey === 'vibeProFinal' || localKey === 'vibeDailyNotes' || localKey === 'vibeSettings' ? '{}' : '[]';
            const value = data[remoteKey] || fallback;
            if (value !== localStorage.getItem(localKey)) {
                localStorage.setItem(localKey, value);
                changed = true;
            }
        });

        if (changed) {
            hydratePlannerState();
            if (appHasRendered) renderApp(true);
        }
    } catch (e) { 
        console.error("Error loading data:", e); 
    } finally {
        isApplyingRemoteData = false;
    }
}

let dailyData = safeObject(safeReadJSON('vibeProFinal', {}));
let dailyNotes = safeObject(safeReadJSON('vibeDailyNotes', {}));
let reports = safeArray(safeReadJSON('vibeReports', []));
let trackedExams = safeArray(safeReadJSON('vibeExams', []));
let examCategories = safeArray(safeReadJSON('vibeExamCategories', []));
let habitBlueprint = safeArray(safeReadJSON('vibeHabits', []));
let recurringTasks = safeArray(safeReadJSON('vibeRecurringTasks', []));
let plannerTemplates = safeArray(safeReadJSON('vibeTemplates', []));
let focusLog = safeArray(safeReadJSON('vibeFocusLog', []));

let parsedSettings = safeObject(safeReadJSON('vibeSettings', {}));
let settings = buildSettings(parsedSettings);

function buildSettings(source = {}) {
    return {
        theme: source.theme || '#a29bfe',
        dim: clampNumber(source.dim !== undefined ? source.dim : 0.6, 0, 0.9, 0.6),
        workTime: clampNumber(source.workTime || 25, 1, 120, 25),
        breakTime: clampNumber(source.breakTime || 5, 1, 60, 5),
        soundEnabled: source.soundEnabled !== undefined ? source.soundEnabled : true,
        soundType: source.soundType || 'classic',
        notificationsEnabled: source.notificationsEnabled || false,
        workMsg: source.workMsg || "TIME FOR A BREAK!",
        breakMsg: source.breakMsg || "BACK TO WORK!",
        hundredPercentMsg: source.hundredPercentMsg || "Solid work today. You did what you promised yourself. Now rest, reset, and bring the same discipline tomorrow. The streak continues."
    };
}

function hydratePlannerState() {
    dailyData = safeObject(safeReadJSON('vibeProFinal', {}));
    dailyNotes = safeObject(safeReadJSON('vibeDailyNotes', {}));
    reports = safeArray(safeReadJSON('vibeReports', []));
    trackedExams = safeArray(safeReadJSON('vibeExams', []));
    examCategories = safeArray(safeReadJSON('vibeExamCategories', []));
    habitBlueprint = safeArray(safeReadJSON('vibeHabits', []));
    recurringTasks = safeArray(safeReadJSON('vibeRecurringTasks', []));
    plannerTemplates = safeArray(safeReadJSON('vibeTemplates', []));
    focusLog = safeArray(safeReadJSON('vibeFocusLog', []));
    parsedSettings = safeObject(safeReadJSON('vibeSettings', {}));
    settings = buildSettings(parsedSettings);
}

const motivationalQuotes = [
    "Discipline equals freedom.",
    "Do something today that your future self will thank you for.",
    "The secret of getting ahead is getting started.",
    "It always seems impossible until it's done.",
    "Don't stop when you're tired. Stop when you're done.",
    "Focus on being productive instead of busy.",
    "Small daily improvements are the key to staggering long-term results.",
    "Your only limit is you.",
    "Make today your masterpiece."
];

let appHasRendered = false;
let examNotificationInterval = null;
let examNotificationShownDate = null;

function renderApp(fromSync = false) {
    hydratePlannerState();
    const todayStr = dateKeyFromLocal(new Date());
    const datePicker = document.getElementById('datePicker');
    const monthPicker = document.getElementById('monthPicker');
    if (datePicker && !datePicker.value) datePicker.value = todayStr;
    if (monthPicker && !monthPicker.value) monthPicker.value = todayStr.slice(0, 7);
    setRandomQuote();
    applySettings();
    checkRollover(); 
    applyRecurringTasksToPlanner();
    let normalized = false;
    Object.keys(dailyData).forEach(date => { if (normalizeDuplicateTasks(date)) normalized = true; });
    if (normalized) save();
    calculateStreak(); 
    renderReports();
    renderHabitBlueprint();
    initNavDragDrop();
    
    const dailyContainer = document.getElementById('daily-container');
    if (dailyContainer) dailyContainer.innerHTML = '';
    const sortedDates = Object.keys(dailyData).sort();
    sortedDates.forEach(d => renderDailyCard(d));
    
    ['month', 'year'].forEach(t => {
        const list = document.getElementById(`list-${t}`);
        if (list) list.innerHTML = '';
        getGoals(t).forEach((g, idx) => renderGoal(t, g.text, g.done, idx));
    });

    scrollToToday(true); 
    initBackground();
    hydrateTimerAndReminders();
    // Check after every render, including a remote-sync render. The
    // in-memory date guard prevents duplicate popups during this app session.
    setTimeout(checkUpcomingExamNotification, fromSync ? 100 : 2000);
    if (!examNotificationInterval) {
        examNotificationInterval = setInterval(checkUpcomingExamNotification, 60000);
    }

    document.querySelectorAll('.bottom-goals .card').forEach(card => {
        init3DTilt(card);
    });
    const examModal = document.getElementById('examModal');
    if (examModal?.classList.contains('show')) renderExams();
    appHasRendered = true;
}

window.addEventListener('load', () => {
    // Clear the legacy persistent flag once per genuinely loaded window.
    localStorage.removeItem('vibeExamNotifDate');
    renderApp();
    initPWAEnhancements();
}, { once: true });

function setRandomQuote() {
    const quote = motivationalQuotes[Math.floor(Math.random() * motivationalQuotes.length)];
    const banner = document.getElementById('quoteBanner');
    if (banner) banner.innerText = `"${quote}"`;
}

function init3DTilt(card) {
    if (!card || card.dataset.tiltReady === 'true') return;
    card.dataset.tiltReady = 'true';
    card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
    });
}

function checkUpcomingExamNotification() {
    if (trackedExams.length === 0) return;
    const todayStr = dateKeyFromLocal(new Date());
    // Keep this guard in memory only so every fresh app launch can show the
    // reminder again. The old localStorage guard incorrectly suppressed the
    // popup after reopening the planner on the same day.
    if (examNotificationShownDate === todayStr) return;

    const today = new Date(); 
    today.setHours(0,0,0,0); 
    
    const upcomingExams = trackedExams.map(exam => {
        const examDate = parseLocalDate(exam.date);
        if (Number.isNaN(examDate.getTime())) return;
        const diffDays = Math.round((examDate - today) / (1000 * 60 * 60 * 24));
        return { ...exam, diffDays };
    }).filter(e => e.diffDays >= 0).sort((a,b) => a.diffDays - b.diffDays);

    if (upcomingExams.length > 0) {
        const closest = upcomingExams[0];
        let msg = "";
        if (closest.diffDays === 0) msg = `${closest.name} is today. You've got this.`;
        else if (closest.diffDays === 1) msg = `Only 1 day left for ${closest.name}. Stay locked in.`;
        else msg = `${closest.diffDays} days left for ${closest.name}. Keep building momentum.`;

        // Exam reminders are intentionally visual-only; do not play any sound.
        showExamReminderModal(closest, msg);
        examNotificationShownDate = todayStr;
    }
}

function showExamReminderModal(exam, message) {
    let modal = document.getElementById('examReminderModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'examReminderModal';
        modal.className = 'modal-overlay custom-exam-overlay';
        modal.innerHTML = `
            <div class="modal-card exam-reminder-card">
                <div class="reminder-icon-ring">${UI_ICONS.targetLg}</div>
                <h2>Exam Reminder</h2>
                <div class="exam-reminder-badge">Closest upcoming exam</div>
                <p id="examReminderName" class="exam-reminder-name"></p>
                <p id="examReminderMessage" class="exam-reminder-message"></p>
                <button class="add-btn modal-footer-btn" onclick="closeModal('examReminderModal')">Got it — back to work</button>
            </div>
        `;
        document.body.appendChild(modal);
    }
    document.getElementById('examReminderName').innerText = exam.name;
    document.getElementById('examReminderMessage').innerText = message;
    openModal('examReminderModal');
}

let draggedNav = null;
function handleNavDragStart(e) { draggedNav = this; e.dataTransfer.effectAllowed = 'move'; this.style.opacity = '0.5'; }
function handleNavDragOver(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this.classList.add('nav-drag-over'); return false; }
function handleNavDragLeave(e) { this.classList.remove('nav-drag-over'); }
function handleNavDragEnd(e) { this.style.opacity = '1'; document.querySelectorAll('.draggable-nav').forEach(el => el.classList.remove('nav-drag-over')); }
function handleNavDrop(e) {
    e.stopPropagation(); this.classList.remove('nav-drag-over');
    if (draggedNav !== this) {
        const container = document.getElementById('navControlsRow');
        const allItems = [...container.querySelectorAll('.draggable-nav')];
        const draggedIdx = allItems.indexOf(draggedNav);
        const targetIdx = allItems.indexOf(this);
        if (draggedIdx < targetIdx) { this.after(draggedNav); } else { this.before(draggedNav); }
        const newOrder = [...container.querySelectorAll('.draggable-nav')].map(el => el.id);
        localStorage.setItem('vibeNavOrder', JSON.stringify(newOrder));
    }
    return false;
}

function initNavDragDrop() {
    const savedOrder = safeArray(safeReadJSON('vibeNavOrder', []));
    const container = document.getElementById('navControlsRow');
    if (!container) return;
    if (savedOrder.length > 0) {
        savedOrder.forEach(id => {
            const el = document.getElementById(id);
            if (el) container.appendChild(el);
        });
        const themeBtn = document.getElementById('nav-theme');
        const settingsBtn = document.getElementById('nav-settings');
        if (themeBtn && !savedOrder.includes('nav-theme') && settingsBtn) {
            settingsBtn.before(themeBtn);
        }
        const importFile = document.getElementById('importFile');
        if (importFile) container.appendChild(importFile);
    }
    document.querySelectorAll('.draggable-nav').forEach(el => {
        if (el.dataset.dragReady === 'true') return;
        el.dataset.dragReady = 'true';
        el.addEventListener('dragstart', handleNavDragStart);
        el.addEventListener('dragover', handleNavDragOver);
        el.addEventListener('dragleave', handleNavDragLeave);
        el.addEventListener('drop', handleNavDrop);
        el.addEventListener('dragend', handleNavDragEnd);
    });
}

function toggleDropdown(event) {
    event.stopPropagation();
    document.getElementById('dataDropdown').classList.toggle('show');
}

window.onclick = function(event) {
    if (!event.target.closest('.dropdown-btn')) {
        var dropdowns = document.getElementsByClassName("dropdown-menu");
        for (var i = 0; i < dropdowns.length; i++) {
            if (dropdowns[i].classList.contains('show')) dropdowns[i].classList.remove('show');
        }
    }
}

let sharedAudioCtx = null;
function ensureAudioUnlocked() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
            sharedAudioCtx = new AudioCtx();
        }
        if (sharedAudioCtx.state === 'suspended') {
            sharedAudioCtx.resume().catch(() => {});
        }
        return sharedAudioCtx;
    } catch (_) {
        return null;
    }
}

function playAlarm(overrideType = null) {
    if (!settings.soundEnabled && overrideType === null) return;
    try {
        const ctx = ensureAudioUnlocked();
        if (!ctx) return;
        const type = overrideType || settings.soundType;

        if (type === 'classic') {
            for(let i = 0; i < 3; i++) {
                let offset = i * 1.2;
                const osc1 = ctx.createOscillator(); const gain1 = ctx.createGain();
                osc1.connect(gain1); gain1.connect(ctx.destination);
                osc1.type = 'sine'; osc1.frequency.setValueAtTime(880, ctx.currentTime + offset);
                gain1.gain.setValueAtTime(1, ctx.currentTime + offset); gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + offset + 0.5);
                osc1.start(ctx.currentTime + offset); osc1.stop(ctx.currentTime + offset + 0.5);

                const osc2 = ctx.createOscillator(); const gain2 = ctx.createGain();
                osc2.connect(gain2); gain2.connect(ctx.destination);
                osc2.type = 'sine'; osc2.frequency.setValueAtTime(880, ctx.currentTime + offset + 0.6);
                gain2.gain.setValueAtTime(1, ctx.currentTime + offset + 0.6); gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + offset + 1.1);
                osc2.start(ctx.currentTime + offset + 0.6); osc2.stop(ctx.currentTime + offset + 1.1);
            }
        } else if (type === 'chime') {
            for(let i = 0; i < 3; i++) {
                let offset = i * 1.5;
                const osc = ctx.createOscillator(); const gain = ctx.createGain();
                osc.connect(gain); gain.connect(ctx.destination);
                osc.type = 'sine'; osc.frequency.setValueAtTime(1046.50, ctx.currentTime + offset);
                gain.gain.setValueAtTime(1, ctx.currentTime + offset); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + offset + 1.5);
                osc.start(ctx.currentTime + offset); osc.stop(ctx.currentTime + offset + 1.5);
            }
        } else if (type === 'digital') {
            for(let burst = 0; burst < 3; burst++) {
                let offset = burst * 0.8;
                for(let i=0; i<3; i++) {
                    const time = ctx.currentTime + offset + (i * 0.15);
                    const osc = ctx.createOscillator(); const gain = ctx.createGain();
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.type = 'square'; osc.frequency.setValueAtTime(800, time);
                    gain.gain.setValueAtTime(0.15, time); gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
                    osc.start(time); osc.stop(time + 0.1);
                }
            }
        } else if (type === 'chord') {
            const notes = [523.25, 659.25, 783.99, 1046.50];
            for(let repeat = 0; repeat < 3; repeat++) {
                let offset = repeat * 1.0;
                notes.forEach((freq, i) => {
                    const time = ctx.currentTime + offset + (i * 0.12);
                    const osc = ctx.createOscillator(); const gain = ctx.createGain();
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, time);
                    gain.gain.setValueAtTime(0.3, time); gain.gain.exponentialRampToValueAtTime(0.01, time + 0.6);
                    osc.start(time); osc.stop(time + 0.6);
                });
            }
        }
    } catch(e) { console.log("Audio not supported"); }
}

function testSound() { playAlarm(document.getElementById('soundTypeSelect').value); }

function requestNotificationPermission() {
    if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
    }
}

function postToServiceWorker(payload) {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready
        .then(reg => {
            const worker = reg.active || navigator.serviceWorker.controller;
            if (worker) worker.postMessage(payload);
        })
        .catch(() => {});
}

function sendSystemNotification(title, msg, tag = 'pro-planner-timer') {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const options = {
        body: msg,
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [280, 120, 280, 120, 420],
        data: { url: './index.html?app=new', tag }
    };
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
            .then(reg => reg.showNotification(title, options))
            .catch(() => {
                try { new Notification(title, options); } catch (_) {}
            });
    } else {
        try { new Notification(title, options); } catch (_) {}
    }
}

function showNotification(title, msg, tag = 'pro-planner-timer', tone = 'info', icon = UI_ICONS.bellLg) {
    // Always display inside the app right in the center.
    showAppAlert(title, msg, tone, 'Got it', icon);
    // Also send OS/Service Worker notification so it alerts when minimized/backgrounded.
    if (settings.notificationsEnabled || document.hidden) {
        sendSystemNotification(title, msg, tag);
    }
}

const REMINDERS_KEY = 'vibeCustomReminders';
function getStoredReminders() {
    return safeArray(safeReadJSON(REMINDERS_KEY, [])).filter(r => r && Number.isFinite(Number(r.triggerAt)));
}
function saveStoredReminders(list) {
    try { localStorage.setItem(REMINDERS_KEY, JSON.stringify(list)); } catch (_) {}
}

function setCustomReminder() {
    const msg = document.getElementById('customRemMsg').value.trim();
    const mins = parseInt(document.getElementById('customRemTime').value, 10);
    if (!msg || !mins || mins <= 0) {
        showAppAlert('Invalid Reminder', 'Please enter a valid message and duration in minutes.', 'warn');
        return;
    }
    ensureAudioUnlocked();
    if (settings.notificationsEnabled) requestNotificationPermission();

    const reminder = {
        id: Date.now(),
        msg: toTitleCase(msg),
        triggerAt: Date.now() + mins * 60 * 1000
    };
    const list = getStoredReminders();
    list.push(reminder);
    saveStoredReminders(list);
    startBackgroundTicker();
    postToServiceWorker({
        type: 'SCHEDULE_REMINDER',
        id: reminder.id,
        triggerAt: reminder.triggerAt,
        title: 'Reminder',
        body: reminder.msg
    });

    document.getElementById('customRemMsg').value = '';
    document.getElementById('customRemTime').value = '';
    showAppAlert('Reminder Set', `"${reminder.msg}" will ring in ${mins} minute(s).`, 'success', 'Got it', UI_ICONS.bellLg);
}

function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocusedElement = document.activeElement;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.display = 'flex'; void modal.offsetWidth; modal.classList.add('show');
    if(id === 'statsModal') renderStats();
    if(id === 'examModal') renderExams();
    if(id === 'habitsModal') renderHabitBlueprint();
    setTimeout(() => {
        const focusTarget = modal.querySelector('input, textarea, select, button, [contenteditable="true"]');
        if (focusTarget) focusTarget.focus();
    }, 50);
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('show'); setTimeout(() => modal.style.display = 'none', 300);
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        setTimeout(() => lastFocusedElement.focus(), 50);
    }
}

function toggleSettingsCheck(inputId) {
    const input = document.getElementById(inputId); input.checked = !input.checked;
    document.getElementById(inputId + 'Check').classList.toggle('checked', input.checked);
    if(input.onchange) input.onchange(); 
}

function applyColorMode(mode) {
    const resolved = mode === 'dark' ? 'dark' : 'light';
    const isLight = resolved === 'light';
    if (isLight) document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');

    const btn = document.getElementById('nav-theme');
    if (btn) {
        const label = isLight ? 'Switch to dark mode' : 'Switch to light mode';
        btn.title = label;
        btn.setAttribute('aria-label', label);
        btn.setAttribute('aria-pressed', String(isLight));
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', isLight ? '#f4f5f7' : '#0c0d11');
}

function toggleColorMode() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const next = isLight ? 'dark' : 'light';
    try { localStorage.setItem('vibeColorMode', next); } catch (e) {}
    applyColorMode(next);
}

function applySettings() {
    applyColorMode(localStorage.getItem('vibeColorMode') || 'light');
    document.documentElement.style.setProperty('--primary', settings.theme);
    document.documentElement.style.setProperty('--bg-dim', `rgba(0,0,0,${settings.dim})`);
    
    document.getElementById('bgDimSlider').value = settings.dim;
    document.getElementById('workTimeInput').value = settings.workTime || 25;
    document.getElementById('breakTimeInput').value = settings.breakTime || 5;
    
    document.getElementById('soundToggle').checked = settings.soundEnabled;
    document.getElementById('soundToggleCheck').classList.toggle('checked', settings.soundEnabled);

    document.getElementById('soundTypeSelect').value = settings.soundType || 'classic';
    
    document.getElementById('notifToggle').checked = settings.notificationsEnabled;
    document.getElementById('notifToggleCheck').classList.toggle('checked', settings.notificationsEnabled);

    document.getElementById('workMsgInput').value = settings.workMsg || "Time for a break!";
    document.getElementById('breakMsgInput').value = settings.breakMsg || "Back to work!";
    
    let hInput = document.getElementById('hundredMsgInput');
    if(hInput) hInput.value = settings.hundredPercentMsg;
    
    const themeLower = String(settings.theme || '').toLowerCase();
    document.querySelectorAll('.color-swatch').forEach(s => {
        const swatchHex = String(s.dataset.color || '').toLowerCase();
        s.classList.toggle('active', swatchHex === themeLower || s.style.backgroundColor === settings.theme || s.style.background === settings.theme);
    });
    const customPicker = document.getElementById('customColorPicker');
    if (customPicker && /^#[0-9a-f]{6}$/i.test(themeLower)) customPicker.value = themeLower;

    document.getElementById('btnWork').innerText = `Work (${settings.workTime || 25}m)`;
    document.getElementById('btnBreak').innerText = `Break (${settings.breakTime || 5}m)`;
    
    if (!isRunning) setTimerMode(currentMode, false);
}

function setThemeColor(color, element) {
    settings.theme = color; document.documentElement.style.setProperty('--primary', color);
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    if(element && element.classList.contains('color-swatch')) element.classList.add('active');
}

function updateDimming() {
    const val = document.getElementById('bgDimSlider').value;
    document.documentElement.style.setProperty('--bg-dim', `rgba(0,0,0,${val})`);
}

function saveSettings() {
    settings.dim = clampNumber(document.getElementById('bgDimSlider').value, 0, 0.9, 0.6);
    
    let newWorkTime = parseInt(document.getElementById('workTimeInput').value);
    let newBreakTime = parseInt(document.getElementById('breakTimeInput').value);
    settings.workTime = clampNumber(newWorkTime, 1, 120, 25);
    settings.breakTime = clampNumber(newBreakTime, 1, 60, 5);
    
    settings.soundEnabled = document.getElementById('soundToggle').checked;
    settings.soundType = document.getElementById('soundTypeSelect').value;
    settings.notificationsEnabled = document.getElementById('notifToggle').checked;
    settings.workMsg = document.getElementById('workMsgInput').value.trim() || "TIME FOR A BREAK! ☕";
    settings.breakMsg = document.getElementById('breakMsgInput').value.trim() || "BACK TO WORK! 🚀";

    let hInput = document.getElementById('hundredMsgInput');
    if(hInput) settings.hundredPercentMsg = hInput.value.trim() || "Solid work today. You did what you promised yourself. Now rest, reset, and bring the same discipline tomorrow. The streak continues.";

    localStorage.setItem('vibeSettings', JSON.stringify(settings));
    scheduleSyncToFirebase();

    document.getElementById('btnWork').innerText = `Work (${settings.workTime}m)`;
    document.getElementById('btnBreak').innerText = `Break (${settings.breakTime}m)`;
    if(!isRunning) setTimerMode(currentMode, false);
}

let bgInterval;
function initBackground() {
    if (bgInterval) {
        clearInterval(bgInterval);
        bgInterval = null;
    }
    const bgContainer = document.getElementById('bgContainer');
    if (bgContainer) bgContainer.innerHTML = '';
}

const TIMER_STATE_KEY = 'vibeTimerState';
let timerInterval = null;
let timerWorker = null;
let timerEndTime = null;
let timeLeft = 25 * 60;
let isRunning = false;
let currentMode = 'work';
let alarmListenersReady = false;

function persistTimerState() {
    try {
        localStorage.setItem(TIMER_STATE_KEY, JSON.stringify({
            isRunning,
            mode: currentMode,
            endTime: isRunning ? timerEndTime : null,
            remainingSecs: timeLeft,
            durationSecs: (currentMode === 'work' ? (settings.workTime || 25) : (settings.breakTime || 5)) * 60
        }));
    } catch (_) {}
}

function updateTimerDisplay() {
    const safeSecs = Math.max(0, Math.round(timeLeft));
    const m = Math.floor(safeSecs / 60).toString().padStart(2, '0');
    const s = (safeSecs % 60).toString().padStart(2, '0');
    const timeString = `${m}:${s}`;
    const display = document.getElementById('timerDisplay');
    if (display) display.innerText = timeString;
    if (isRunning) document.title = `(${timeString}) PLANNER`;
    else document.title = `PLANNER`;
}

function stopBackgroundTicker() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    if (timerWorker) {
        try { timerWorker.terminate(); } catch (_) {}
        timerWorker = null;
    }
}

function startBackgroundTicker() {
    const hasReminders = getStoredReminders().length > 0;
    if (!isRunning && !hasReminders) {
        stopBackgroundTicker();
        return;
    }
    if (timerWorker || timerInterval) return;

    // Web Worker ticker resists Chrome/Edge background-tab interval throttling.
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
        try {
            const workerSrc = 'setInterval(() => postMessage(Date.now()), 500);';
            const blobUrl = URL.createObjectURL(new Blob([workerSrc], { type: 'application/javascript' }));
            timerWorker = new Worker(blobUrl);
            URL.revokeObjectURL(blobUrl);
            timerWorker.onmessage = () => checkScheduledAlarms();
            return;
        } catch (_) {
            timerWorker = null;
        }
    }
    timerInterval = setInterval(() => checkScheduledAlarms(), 500);
}

function completeRunningTimer(finishedLateMs = 0) {
    const finishedMode = currentMode;
    isRunning = false;
    timerEndTime = null;
    const btn = document.getElementById('btnTimerStart');
    if (btn) btn.innerText = 'Start';
    postToServiceWorker({ type: 'CANCEL_TIMER', tag: 'pro-planner-timer' });

    const nextMode = finishedMode === 'work' ? 'break' : 'work';
    currentMode = nextMode;
    const btnWork = document.getElementById('btnWork');
    const btnBreak = document.getElementById('btnBreak');
    if (btnWork) btnWork.classList.toggle('active', nextMode === 'work');
    if (btnBreak) btnBreak.classList.toggle('active', nextMode === 'break');
    timeLeft = (nextMode === 'work' ? (settings.workTime || 25) : (settings.breakTime || 5)) * 60;
    persistTimerState();
    updateTimerDisplay();
    if (getStoredReminders().length === 0) stopBackgroundTicker();

    runConfetti({ particleCount: 150, spread: 80, zIndex: 10060 });
    playAlarm();
    let msg = finishedMode === 'work' ? settings.workMsg : settings.breakMsg;
    if (finishedLateMs > 10000) {
        const minsAgo = Math.max(1, Math.round(finishedLateMs / 60000));
        msg = `${msg}\n(Finished ~${minsAgo} min ago while you were away.)`;
    }
    if (finishedMode === 'work') logFocusSession(settings.workTime || 25);
    showNotification(
        finishedMode === 'work' ? 'Timer finished' : 'Break over',
        msg,
        'pro-planner-timer',
        finishedMode === 'work' ? 'success' : 'info',
        UI_ICONS.bellLg
    );
}

function checkDueReminders() {
    const list = getStoredReminders();
    if (list.length === 0) return;
    const now = Date.now();
    const due = [];
    const pending = [];
    list.forEach(item => {
        if (now >= Number(item.triggerAt)) due.push(item);
        else pending.push(item);
    });
    if (due.length === 0) return;

    saveStoredReminders(pending);
    due.forEach(rem => {
        postToServiceWorker({ type: 'CANCEL_REMINDER', id: rem.id });
        playAlarm();
        const lateMs = now - Number(rem.triggerAt);
        const body = lateMs > 15000
            ? `${rem.msg}\n(Scheduled while you were away.)`
            : rem.msg;
        showNotification('Reminder', body, `pro-planner-rem-${rem.id}`, 'warn', UI_ICONS.bellLg);
    });
    if (!isRunning && pending.length === 0) stopBackgroundTicker();
}

function checkScheduledAlarms() {
    if (isRunning && timerEndTime) {
        const remainingMs = timerEndTime - Date.now();
        if (remainingMs <= 0) {
            completeRunningTimer(-remainingMs);
        } else {
            const secs = Math.ceil(remainingMs / 1000);
            if (secs !== timeLeft) {
                timeLeft = secs;
                updateTimerDisplay();
            }
        }
    }
    checkDueReminders();
}

function hydrateTimerAndReminders() {
    if (!alarmListenersReady) {
        alarmListenersReady = true;
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) checkScheduledAlarms();
        });
        window.addEventListener('focus', () => checkScheduledAlarms());
        window.addEventListener('pageshow', () => checkScheduledAlarms());
    }

    const saved = safeObject(safeReadJSON(TIMER_STATE_KEY, null));
    if (saved && (saved.mode === 'work' || saved.mode === 'break')) {
        currentMode = saved.mode;
        const btnWork = document.getElementById('btnWork');
        const btnBreak = document.getElementById('btnBreak');
        if (btnWork) btnWork.classList.toggle('active', currentMode === 'work');
        if (btnBreak) btnBreak.classList.toggle('active', currentMode === 'break');
        const btn = document.getElementById('btnTimerStart');

        if (saved.isRunning && Number.isFinite(Number(saved.endTime))) {
            isRunning = true;
            timerEndTime = Number(saved.endTime);
            const remainingMs = timerEndTime - Date.now();
            if (remainingMs <= 0) {
                completeRunningTimer(-remainingMs);
            } else {
                timeLeft = Math.ceil(remainingMs / 1000);
                if (btn) btn.innerText = 'Pause';
                updateTimerDisplay();
                startBackgroundTicker();
                postToServiceWorker({
                    type: 'SCHEDULE_TIMER',
                    tag: 'pro-planner-timer',
                    triggerAt: timerEndTime,
                    title: currentMode === 'work' ? 'Timer finished' : 'Break over',
                    body: currentMode === 'work' ? settings.workMsg : settings.breakMsg
                });
            }
        } else {
            isRunning = false;
            timerEndTime = null;
            timeLeft = clampNumber(saved.remainingSecs, 1, 7200, (currentMode === 'work' ? (settings.workTime || 25) : (settings.breakTime || 5)) * 60);
            if (btn) btn.innerText = 'Start';
            updateTimerDisplay();
        }
    }

    const reminders = getStoredReminders();
    if (reminders.length > 0) {
        checkDueReminders();
        const stillPending = getStoredReminders();
        stillPending.forEach(rem => {
            postToServiceWorker({
                type: 'SCHEDULE_REMINDER',
                id: rem.id,
                triggerAt: rem.triggerAt,
                title: 'Reminder',
                body: rem.msg
            });
        });
        if (stillPending.length > 0) startBackgroundTicker();
    }
}

function setTimerMode(mode, persist = true) {
    if (isRunning && persist) {
        isRunning = false;
        timerEndTime = null;
        postToServiceWorker({ type: 'CANCEL_TIMER', tag: 'pro-planner-timer' });
        const btn = document.getElementById('btnTimerStart');
        if (btn) btn.innerText = 'Start';
    }
    currentMode = mode;
    document.getElementById('btnWork').classList.toggle('active', mode === 'work');
    document.getElementById('btnBreak').classList.toggle('active', mode === 'break');
    let wTime = settings.workTime || 25; let bTime = settings.breakTime || 5;
    timeLeft = mode === 'work' ? wTime * 60 : bTime * 60;
    if (persist) persistTimerState();
    updateTimerDisplay();
    if (persist && getStoredReminders().length === 0) stopBackgroundTicker();
}

function toggleTimer() {
    const btn = document.getElementById('btnTimerStart');
    if (isRunning) {
        timeLeft = timerEndTime ? Math.max(0, Math.ceil((timerEndTime - Date.now()) / 1000)) : timeLeft;
        isRunning = false;
        timerEndTime = null;
        if (btn) btn.innerText = 'Start';
        postToServiceWorker({ type: 'CANCEL_TIMER', tag: 'pro-planner-timer' });
        persistTimerState();
        updateTimerDisplay();
        if (getStoredReminders().length === 0) stopBackgroundTicker();
    } else {
        ensureAudioUnlocked();
        if (settings.notificationsEnabled) requestNotificationPermission();
        if (timeLeft <= 0) {
            timeLeft = (currentMode === 'work' ? (settings.workTime || 25) : (settings.breakTime || 5)) * 60;
        }
        isRunning = true;
        timerEndTime = Date.now() + timeLeft * 1000;
        if (btn) btn.innerText = 'Pause';
        persistTimerState();
        updateTimerDisplay();
        startBackgroundTicker();
        postToServiceWorker({
            type: 'SCHEDULE_TIMER',
            tag: 'pro-planner-timer',
            triggerAt: timerEndTime,
            title: currentMode === 'work' ? 'Timer finished' : 'Break over',
            body: currentMode === 'work' ? settings.workMsg : settings.breakMsg
        });
    }
}

function resetTimer() { setTimerMode(currentMode); }

function save() {
    try {
        localStorage.setItem('vibeProFinal', JSON.stringify(dailyData));
        localStorage.setItem('vibeDailyNotes', JSON.stringify(dailyNotes));
        scheduleSyncToFirebase();
        return true;
    } catch (error) {
        console.error('Failed to save planner data:', error);
        notifyUser('SAVE FAILED', 'Browser storage is full or unavailable. Export a backup before closing.', 'error', 6000);
        return false;
    }
}

function calculateStreak() {
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    const todayStr = dateKeyFromLocal(cursor);
    const todayScore = getDailyScore(todayStr);

    if (todayScore === null || todayScore < 70) {
        cursor.setDate(cursor.getDate() - 1);
    }

    while (true) {
        const dateStr = dateKeyFromLocal(cursor);
        const score = getDailyScore(dateStr);
        if (score !== null && score >= 70) {
            streak += 1;
            cursor.setDate(cursor.getDate() - 1);
        } else {
            break;
        }
    }

    const streakElement = document.getElementById('streakCount');
    if(streakElement) streakElement.innerText = streak;
}

function updateProgress(date) {
    const score = getDailyScore(date);
    if (score === null) {
        if(document.getElementById(`prog-${date}`)) document.getElementById(`prog-${date}`).style.width = "0%";
        if(document.getElementById(`perc-${date}`)) document.getElementById(`perc-${date}`).innerText = "0%";
        return;
    }
    const finalPercent = Math.max(0, Math.min(100, score));
    if(document.getElementById(`prog-${date}`)) document.getElementById(`prog-${date}`).style.width = finalPercent + "%";
    if(document.getElementById(`perc-${date}`)) document.getElementById(`perc-${date}`).innerText = finalPercent + "%";
}

function addHabit() {
    const name = toTitleCase(document.getElementById('habitName').value.trim());
    if(!name) return;
    const habitText = "🔄 " + name;
    const startTime = document.getElementById('habit-st-time').value;
    const endTime = document.getElementById('habit-en-time').value;
    const habit = { id: Date.now(), text: habitText };
    if (startTime) habit.startTime = startTime;
    if (endTime) habit.endTime = endTime;
    habitBlueprint.push(habit); 
    localStorage.setItem('vibeHabits', JSON.stringify(habitBlueprint)); 
    scheduleSyncToFirebase();
    document.getElementById('habitName').value = ''; 
    document.getElementById('habit-st-time').value = '';
    document.getElementById('habit-en-time').value = '';
    document.getElementById('habit-time-row').classList.remove('show');
    renderHabitBlueprint();

    const todayStr = dateKeyFromLocal(new Date());
    let changed = false;

    Object.keys(dailyData).forEach(dateStr => {
        if (dateStr >= todayStr) {
            if (!dailyData[dateStr].some(t => t.text === habitText)) {
                const task = { text: habitText, priority: 'prio-med', done: false };
                if (startTime) task.startTime = startTime;
                if (endTime) task.endTime = endTime;
                dailyData[dateStr].push(task);
                changed = true;
                sortTasks(dateStr);
                const ul = document.getElementById(`list-${dateStr}`);
                if(ul) {
                    ul.innerHTML = ''; 
                    dailyData[dateStr].forEach((t, i) => renderTask(dateStr, t, i));
                }
                updateProgress(dateStr);
            }
        }
    });
    if (changed) { save(); calculateStreak(); }
}

function removeHabit(id) {
    habitBlueprint = habitBlueprint.filter(h => Number(h.id) !== Number(id)); 
    localStorage.setItem('vibeHabits', JSON.stringify(habitBlueprint)); 
    scheduleSyncToFirebase(); 
    renderHabitBlueprint();
}

function renderHabitBlueprint() {
    const container = document.getElementById('habitList');
    if (!container) return;
    if(habitBlueprint.length === 0) { 
        container.innerHTML = `<p class="empty-state">No habits set yet.</p>`; 
        return; 
    }
    container.innerHTML = habitBlueprint.filter(habit => Number.isFinite(Number(habit.id))).map(habit => {
        const habitId = Number(habit.id);
        const habitLabel = stripHabitPrefix(habit.text);
        const habitTime = habit.startTime
            ? `${formatTime12h(habit.startTime)}${habit.endTime ? ` – ${formatTime12h(habit.endTime)}` : ''}`
            : '';
        return `
        <div class="entity-row">
            <div>
                <div class="entity-title"><span class="habit-inline-icon">${UI_ICONS.repeat}</span><span>${escapeHTML(habitLabel)}</span></div>
                ${habitTime ? `<div class="entity-sub">${UI_ICONS.clock}<span>${escapeHTML(habitTime)}</span></div>` : ''}
            </div>
            <button class="task-del" onclick="removeHabit(${habitId})" aria-label="Remove habit">${UI_ICONS.x}</button>
        </div>
    `;
    }).join('');
}

function checkRollover() {
    const todayStr = dateKeyFromLocal(new Date());
    let changed = false;
    Object.keys(dailyData).sort().forEach(dateStr => {
        if (dateStr < todayStr) {
            dailyData[dateStr].forEach(task => {
                if (!task.done && !task.rolledOver) {
                    task.rolledOver = true;
                    changed = true;
                    if (task.text.startsWith("🔄 ")) return;

                    const newTask = cloneTaskForRollover(task);
                    newTask.rolledFrom = dateStr;
                    const targetDate = getNextDateKey(dateStr);
                    mergeTaskIntoDate(targetDate, newTask);
                    normalizeDuplicateTasks(targetDate);
                    changed = true;
                }
            });
            if (normalizeDuplicateTasks(dateStr)) changed = true;
        }
    });

    if (addHabitTasksForDate(todayStr)) changed = true;
    if (changed) { save(); calculateStreak(); }
}

function sortTasks(date) {
    const prioMap = { 'prio-high': 1, 'prio-med': 2, 'prio-low': 3 };
    if(dailyData[date]) { 
        normalizeDuplicateTasks(date);
        dailyData[date].sort((a, b) => {
            const hasTimeA = !!a.startTime;
            const hasTimeB = !!b.startTime;

            if (hasTimeA && hasTimeB) {
                if (a.startTime === b.startTime) return prioMap[a.priority || 'prio-low'] - prioMap[b.priority || 'prio-low'];
                return a.startTime.localeCompare(b.startTime);
            } else if (hasTimeA) { return -1; }
              else if (hasTimeB) { return 1; }
              else { return prioMap[a.priority || 'prio-low'] - prioMap[b.priority || 'prio-low']; }
        });
    }
}

function centerCardInstantly(card) {
    const container = document.getElementById('daily-container');
    if (!container || !card) return;
    const prevBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';
    const cardRect = card.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const targetLeft = container.scrollLeft + (cardRect.left - containerRect.left) - (container.clientWidth - cardRect.width) / 2;
    container.scrollLeft = Math.max(0, targetLeft);
    container.style.scrollBehavior = prevBehavior;
}

function scrollToToday(instant = false) {
    const todayStr = dateKeyFromLocal(new Date());
    if (!dailyData[todayStr]) { 
        document.getElementById('datePicker').value = todayStr; 
        createDay(instant); 
    } else {
        const card = document.getElementById(`card-${todayStr}`);
        if (!card) return;
        if (instant) centerCardInstantly(card);
        else card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
}

function createDay(instant = false) {
    const date = document.getElementById('datePicker').value; if(!date || dailyData[date]) return;
    dailyData[date] = [];
    addHabitTasksForDate(date);
    addRecurringTasksForDate(date);
    save(); const container = document.getElementById('daily-container');
    container.innerHTML = ''; Object.keys(dailyData).sort().forEach(d => renderDailyCard(d));
    const card = document.getElementById(`card-${date}`);
    if (!card) return;
    if (instant) {
        centerCardInstantly(card);
    } else {
        setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }), 100);
    }
}

function createMonth() {
    const monthVal = document.getElementById('monthPicker').value; 
    if (!monthVal) { showAppAlert('Select a Month', 'Please select a month first.', 'warn'); return; }
    const [year, month] = monthVal.split('-'); const daysInMonth = new Date(year, month, 0).getDate(); let changed = false;
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${month}-${day.toString().padStart(2, '0')}`;
        if (!dailyData[dateStr]) { 
            dailyData[dateStr] = [];
            addHabitTasksForDate(dateStr);
            addRecurringTasksForDate(dateStr);
            changed = true; 
        }
    }
    if (changed) {
        save(); const container = document.getElementById('daily-container'); container.innerHTML = ''; 
        Object.keys(dailyData).sort().forEach(d => renderDailyCard(d));
        const firstDayStr = `${year}-${month}-01`;
        setTimeout(() => {
            const card = document.getElementById(`card-${firstDayStr}`);
            if(card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }, 100);
        runConfetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } }); 
    } else { showAppAlert('Already Added', 'All days for this month are already in your planner.', 'info'); }
}

async function deleteSelectedMonth() {
    const monthVal = document.getElementById('monthPicker').value;
    if (!monthVal) { showAppAlert('Select a Month', 'Please select a month first.', 'warn'); return; }

    const [year, month] = monthVal.split('-').map(Number);
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const monthLabel = new Date(year, month - 1).toLocaleString('default', { month: 'long', year: 'numeric' });
    const datesToDelete = Object.keys(dailyData).filter(date => date.startsWith(`${monthPrefix}-`));

    if (!datesToDelete.length) {
        showAppAlert('Nothing to Delete', `No days found for ${monthLabel}.`, 'info');
        return;
    }

    const dayCardLabel = datesToDelete.length === 1 ? 'day card' : 'day cards';
    const confirmed = await showAppConfirm(
        `Delete ${monthLabel}?`,
        `This will remove ${datesToDelete.length} ${dayCardLabel} from your planner.`,
        { tone: 'danger', confirmText: 'Delete month', cancelText: 'Cancel' }
    );
    if (!confirmed) return;

    datesToDelete.forEach(date => {
        delete dailyData[date];
        delete dailyNotes[date];
    });

    save();
    calculateStreak();
    const container = document.getElementById('daily-container');
    if (container) {
        container.innerHTML = '';
        Object.keys(dailyData).sort().forEach(d => renderDailyCard(d));
    }
}

/* --- THE NEW SURGICAL DOM CREATION LOGIC 🚀 --- */
function createTaskElement(date, task, idx) {
    const todayStr = dateKeyFromLocal(new Date());
    const li = document.createElement('li'); 
    const isMissed = task.rolledOver || (date < todayStr && !task.done);
    const isHabit = String(task.text || '').startsWith('🔄 ');
    if (isMissed) li.classList.add('missed-task');
    
    li.draggable = true; li.dataset.index = idx; li.dataset.date = date;
    li.addEventListener('dragstart', handleDragStartDay); li.addEventListener('dragover', handleDragOverDay);
    li.addEventListener('dragleave', handleDragLeaveDay); li.addEventListener('drop', handleDropDay); li.addEventListener('dragend', handleDragEndDay);
    
    let subtasksHTML = '';
    let hasSubtasks = task.subtasks && task.subtasks.length > 0;
    let toggleBtnHTML = hasSubtasks
        ? `<button class="collapse-subtask-btn ${task.stCollapsed ? 'is-collapsed' : ''}" onclick="toggleSubtaskList('${date}', ${idx})" title="Toggle subtasks" aria-label="Toggle subtasks">${UI_ICONS.chevronDown}</button>`
        : '';
    
    if(hasSubtasks) {
        subtasksHTML = `<ul class="subtask-list" style="display: ${task.stCollapsed ? 'none' : 'block'};">`;
        task.subtasks.forEach((st, sIdx) => {
            let stClass = st.done ? "done" : "";
            let liClass = "subtask-item";
            if (date < todayStr && !st.done) liClass += " missed-task";

            subtasksHTML += `
                <li class="${liClass}" data-subtask-index="${sIdx}">
                    <button type="button" class="subtask-drag-handle" title="Drag to reorder" aria-label="Drag to reorder subtask">${UI_ICONS.dragLines}</button>
                    <div class="custom-checkbox subtask-checkbox ${st.done ? 'checked' : ''}" onclick="handleSubtaskCheck('${date}', ${idx}, ${sIdx})"></div>
                    <span class="subtask-text ${stClass}" contenteditable="${date >= todayStr}" onblur="editSubtask('${date}', ${idx}, ${sIdx}, this)" onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">${escapeHTML(st.text)}</span>
                    <button class="task-del" onclick="removeSubtask('${date}', ${idx}, ${sIdx})" aria-label="Delete subtask">${UI_ICONS.xSm}</button>
                </li>
            `;
        });
        subtasksHTML += '</ul>';
    }

    let duration = getDuration(task.startTime, task.endTime);
    let timeStr = task.startTime ? formatTime12h(task.startTime) : 'Set task time';
    if (task.startTime && task.endTime) timeStr += ` – ${formatTime12h(task.endTime)}`;
    let tooltipText = duration ? `${timeStr} (${duration})` : timeStr;
    const editorHTML = `
        <div class="task-time-editor" id="time-edit-${date}-${idx}" onclick="event.stopPropagation()">
            <label>Start<input type="time" id="edit-st-time-${date}-${idx}" value="${escapeHTML(task.startTime || '')}"></label>
            <label>End<input type="time" id="edit-en-time-${date}-${idx}" value="${escapeHTML(task.endTime || '')}"></label>
            <div class="task-time-editor-actions">
                <button onclick="saveTaskTime('${date}', ${idx})">Save</button>
                <button onclick="clearTaskTime('${date}', ${idx})">Clear</button>
            </div>
        </div>
    `;
    const timePillHTML = task.startTime ? `
        <div class="task-time-wrap">
            <button class="task-clock-icon has-time" type="button" title="${escapeHTML(tooltipText)}" onclick="toggleTimeEditor(event, '${date}', ${idx})" aria-label="Edit task time">
                ${UI_ICONS.clock}<span>${escapeHTML(timeStr)}</span>
            </button>
            ${editorHTML}
        </div>
    ` : '';
    const timeActionHTML = !task.startTime ? `
        <div class="task-time-wrap">
            <button class="task-clock-icon task-clock-trigger" type="button" title="Set task time" onclick="toggleTimeEditor(event, '${date}', ${idx})" aria-label="Set task time">
                ${UI_ICONS.clockBtn}
            </button>
            ${editorHTML}
        </div>
    ` : '';

    li.style.flexDirection = 'column'; li.style.alignItems = 'stretch';
    const displayText = stripHabitPrefix(task.text);
    const missedActionsHTML = isMissed ? `
        <div class="missed-status-tag">${UI_ICONS.alertCircle}<span>${task.rolledFrom ? `Rolled from ${escapeHTML(task.rolledFrom)}` : 'Missed'}</span></div>
    ` : '';
    const metaRowHTML = (task.startTime || isMissed) ? `
        <div class="task-meta-row">
            ${timePillHTML}
            ${missedActionsHTML}
        </div>
    ` : '';
    
    li.innerHTML = `
        <div class="task-row-main">
            <div class="task-row-lead">
                <div class="prio-dot ${task.priority || 'prio-low'}" onclick="cyclePriority(this, '${date}', ${idx})" title="Click to change priority"></div>
                <div class="custom-checkbox ${task.done ? 'checked' : ''}" onclick="handleCheck('${date}', ${idx}, this)"></div>
                ${toggleBtnHTML}
            </div>
            <div class="task-text-wrap">
                ${isHabit ? `<span class="habit-inline-icon" title="Daily habit">${UI_ICONS.repeat}</span>` : ''}
                <span class="task-text ${task.done ? 'done' : ''}" contenteditable="${date >= todayStr}" onblur="editTask('${date}', ${idx}, this)" onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">${escapeHTML(displayText)}</span>
            </div>
            <div class="task-row-actions">
                ${timeActionHTML}
                <button class="add-subtask-btn" onclick="toggleSubtaskInput('${date}', ${idx})" title="Add subtask" aria-label="Add subtask">${UI_ICONS.subtask}</button>
                <button class="task-del" onclick="removeSpecificTask('${date}', ${idx}, this)" title="Delete task" aria-label="Delete task">${UI_ICONS.x}</button>
            </div>
        </div>
        ${metaRowHTML}
        ${subtasksHTML}
        <div class="subtask-input-container" id="st-in-cont-${date}-${idx}">
            <input type="text" class="subtask-input" id="st-in-${date}-${idx}" placeholder="Add a subtask..." onkeydown="if(event.key==='Enter') addSubtask('${date}', ${idx})">
            <button class="add-btn subtask-add-confirm" onclick="addSubtask('${date}', ${idx})">Add</button>
        </div>
    `;
    if (hasSubtasks) initSubtaskDragReorder(li, date, idx);
    return li;
}

let activeSubtaskDragCancel = null;

function initSubtaskDragReorder(parentLi, date, tIdx) {
    const list = parentLi.querySelector('.subtask-list');
    if (!list) return;

    list.querySelectorAll('.subtask-drag-handle').forEach(handle => {
        handle.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const item = handle.closest('.subtask-item');
            const items = [...list.querySelectorAll('.subtask-item')];
            if (!item || items.length < 2) return;

            e.preventDefault();
            e.stopPropagation();

            const fromIdx = Number(item.dataset.subtaskIndex);
            const startY = e.clientY;
            const pointerId = e.pointerId;
            let insertAt = fromIdx;
            let finished = false;

            const prevDraggable = parentLi.draggable;
            parentLi.draggable = false;
            item.classList.add('is-dragging');
            handle.classList.add('is-grabbing');
            try { handle.setPointerCapture(pointerId); } catch (_) {}

            const clearIndicators = () => {
                items.forEach(el => el.classList.remove('drop-before', 'drop-after'));
            };

            const computeTarget = (clientY) => {
                clearIndicators();
                const siblings = items.filter(el => el !== item);
                let newSlot = items.length - 1;
                for (let i = 0; i < siblings.length; i++) {
                    const sib = siblings[i];
                    const rect = sib.getBoundingClientRect();
                    const mid = rect.top + rect.height / 2;
                    if (clientY < mid) {
                        sib.classList.add('drop-before');
                        newSlot = i;
                        return newSlot;
                    }
                }
                const lastSib = siblings[siblings.length - 1];
                if (lastSib) lastSib.classList.add('drop-after');
                return newSlot;
            };

            const onMove = (moveEvent) => {
                if (finished || moveEvent.pointerId !== pointerId) return;
                const dy = moveEvent.clientY - startY;
                item.style.transform = `translateY(${dy}px)`;
                insertAt = computeTarget(moveEvent.clientY);
            };

            const finish = (commit) => {
                if (finished) return;
                finished = true;
                activeSubtaskDragCancel = null;
                clearIndicators();
                item.classList.remove('is-dragging');
                handle.classList.remove('is-grabbing');
                item.style.transform = '';
                parentLi.draggable = prevDraggable;
                try { handle.releasePointerCapture(pointerId); } catch (_) {}
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onCancel);

                if (commit && Number.isFinite(fromIdx) && Number.isFinite(insertAt) && insertAt !== fromIdx) {
                    const subtasks = dailyData[date]?.[tIdx]?.subtasks;
                    if (Array.isArray(subtasks) && fromIdx >= 0 && fromIdx < subtasks.length) {
                        const [moved] = subtasks.splice(fromIdx, 1);
                        subtasks.splice(Math.max(0, Math.min(insertAt, subtasks.length)), 0, moved);
                        save();
                        updateTaskElement(date, tIdx);
                    }
                }
            };

            const onUp = (upEvent) => {
                if (upEvent.pointerId !== pointerId) return;
                finish(true);
            };
            const onCancel = (cancelEvent) => {
                if (cancelEvent.pointerId !== pointerId) return;
                finish(false);
            };

            activeSubtaskDragCancel = () => finish(false);
            handle.addEventListener('pointermove', onMove);
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onCancel);
        });
    });
}

function renderTask(date, task, idx) {
    const li = createTaskElement(date, task, idx);
    const ul = document.getElementById(`list-${date}`);
    if (ul) ul.appendChild(li);
}

function updateTaskElement(date, idx) {
    const ul = document.getElementById(`list-${date}`);
    if (!ul) return;
    const oldLi = ul.querySelector(`li[data-index="${idx}"]`);
    if (oldLi) {
        const newLi = createTaskElement(date, dailyData[date][idx], idx);
        ul.replaceChild(newLi, oldLi);
    }
}
/* ---------------------------------------------------- */

function renderDailyCard(date) {
    const todayStr = dateKeyFromLocal(new Date()); const isToday = date === todayStr;
    const card = document.createElement('div'); card.className = `card ${isToday ? 'today-card' : ''}`; card.id = `card-${date}`;
    const dayNoteClass = dailyNotes[date] ? 'has-note' : '';
    const heading = formatDayHeading(date);
    card.innerHTML = `
        <div class="card-header">
            <div class="day-title-group">
                <h3>${escapeHTML(heading.main)}${heading.weekday ? ` <span class="day-weekday">${escapeHTML(heading.weekday)}</span>` : ''}</h3>
                ${isToday ? '<span class="today-badge">Today</span>' : ''}
            </div>
            <span id="perc-${date}" class="day-perc">0%</span>
        </div>
        <div class="progress-container"><div class="progress-fill" id="prog-${date}"></div></div>
        
        <div class="input-group">
            <input type="text" id="in-${date}" placeholder="Add a task..." onkeydown="if(event.key==='Enter') addTask('${date}')">
            <button class="icon-btn" onclick="document.getElementById('time-row-${date}').classList.toggle('show')" title="Set time block" aria-label="Set time block">
                ${UI_ICONS.clockBtn}
            </button>
            <select id="prio-${date}" aria-label="Priority"><option value="prio-high" selected>High</option><option value="prio-med">Med</option><option value="prio-low">Low</option></select>
            <button class="add-btn icon-add-btn" onclick="addTask('${date}')" aria-label="Add task">${UI_ICONS.plus}</button>
        </div>
        <div class="time-picker-row" id="time-row-${date}">
            <input type="time" id="st-time-${date}" aria-label="Start time">
            <span class="time-sep">to</span>
            <input type="time" id="en-time-${date}" aria-label="End time">
        </div>

        <ul id="list-${date}" ondragover="handleDragOverUl(event)" ondrop="handleDropUl(event, '${date}')" style="min-height: 50px; padding-bottom: 12px;"></ul>
        <div class="day-card-footer">
            <button class="remove-day-btn" onclick="removeDay('${date}')">${UI_ICONS.trash}<span>Remove day</span></button>
            <button class="day-note-btn ${dayNoteClass}" onclick="openDayNote('${date}')" title="Day notes">${UI_ICONS.note}<span>Note</span></button>
        </div>
    `;
    document.getElementById('daily-container').appendChild(card); init3DTilt(card);
    sortTasks(date); dailyData[date].forEach((t, idx) => renderTask(date, t, idx)); updateProgress(date);
}

function addTask(date) {
    const val = document.getElementById(`in-${date}`).value.trim();
    const prio = document.getElementById(`prio-${date}`).value; 
    const stTime = document.getElementById(`st-time-${date}`).value;
    const enTime = document.getElementById(`en-time-${date}`).value;
    
    if(!val) return;
    
    let newTask = { text: toTitleCase(val), priority: prio, done: false };
    if (stTime) newTask.startTime = stTime;
    if (enTime) newTask.endTime = enTime;

    mergeTaskIntoDate(date, newTask);
    sortTasks(date);
    
    const ul = document.getElementById(`list-${date}`); ul.innerHTML = ''; 
    dailyData[date].forEach((t, i) => renderTask(date, t, i));
    
    updateProgress(date); save(); calculateStreak(); 
    
    document.getElementById(`in-${date}`).value = "";
    document.getElementById(`st-time-${date}`).value = "";
    document.getElementById(`en-time-${date}`).value = "";
    document.getElementById(`time-row-${date}`).classList.remove('show');
}

let dragSourceDay = null;
function handleDragStartDay(e) { dragSourceDay = this; e.dataTransfer.effectAllowed = 'move'; this.style.opacity = '0.4'; }
function handleDragOverDay(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this.classList.add('drag-over-task'); return false; }
function handleDragLeaveDay(e) { this.classList.remove('drag-over-task'); }
function handleDragEndDay(e) { this.style.opacity = '1'; document.querySelectorAll('li').forEach(li => li.classList.remove('drag-over-task')); }

function handleDropDay(e) {
    e.stopPropagation(); this.classList.remove('drag-over-task');
    if (dragSourceDay && dragSourceDay !== this) {
        const targetDate = this.dataset.date;
        const sourceDate = dragSourceDay.dataset.date;
        const fromIdx = parseInt(dragSourceDay.dataset.index);
        const toIdx = parseInt(this.dataset.index);

        let [movedItem] = dailyData[sourceDate].splice(fromIdx, 1);
        dailyData[targetDate].splice(toIdx, 0, movedItem);

        if (sourceDate !== targetDate) {
            const fromUl = document.getElementById(`list-${sourceDate}`);
            fromUl.innerHTML = ''; dailyData[sourceDate].forEach((t, i) => renderTask(sourceDate, t, i));
            updateProgress(sourceDate);
        }

        sortTasks(targetDate); save();
        const toUl = document.getElementById(`list-${targetDate}`);
        toUl.innerHTML = ''; dailyData[targetDate].forEach((t, i) => renderTask(targetDate, t, i));
        updateProgress(targetDate); calculateStreak();
        if (sourceDate !== targetDate) notifyUser('TASK MOVED', `Moved to ${targetDate}.`, 'success');
    }
    return false;
}

function handleDragOverUl(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }

function handleDropUl(e, targetDate) {
    e.preventDefault();
    if (e.target.id === `list-${targetDate}` && dragSourceDay) {
        const sourceDate = dragSourceDay.dataset.date;
        const fromIdx = parseInt(dragSourceDay.dataset.index);

        let [movedItem] = dailyData[sourceDate].splice(fromIdx, 1);
        dailyData[targetDate].push(movedItem); 

        if (sourceDate !== targetDate) {
            const fromUl = document.getElementById(`list-${sourceDate}`);
            fromUl.innerHTML = ''; dailyData[sourceDate].forEach((t, i) => renderTask(sourceDate, t, i));
            updateProgress(sourceDate);
        }

        sortTasks(targetDate); save();
        const toUl = document.getElementById(`list-${targetDate}`);
        toUl.innerHTML = ''; dailyData[targetDate].forEach((t, i) => renderTask(targetDate, t, i));
        updateProgress(targetDate); calculateStreak();
        if (sourceDate !== targetDate) notifyUser('TASK MOVED', `Moved to ${targetDate}.`, 'success');
    }
}

function formatTime12h(time24) {
    if(!time24) return "";
    let [h, m] = time24.split(':');
    let ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
}

function getDuration(start, end) {
    if(!start || !end) return "";
    let [sh, sm] = start.split(':').map(Number);
    let [eh, em] = end.split(':').map(Number);
    let diff = (eh*60+em) - (sh*60+sm);
    if(diff < 0) diff += 24*60; 
    let h = Math.floor(diff/60);
    let m = diff%60;
    let res = [];
    if(h>0) res.push(`${h}h`);
    if(m>0) res.push(`${m}m`);
    return res.join(' ');
}

function toggleTimeEditor(event, date, idx) {
    event.stopPropagation();
    const targetId = `time-edit-${date}-${idx}`;
    document.querySelectorAll('.task-time-editor.show').forEach(menu => {
        if (menu.id !== targetId) closeTaskTimeEditor(menu);
    });
    const menu = document.getElementById(targetId);
    if (!menu) return;

    if (menu.classList.contains('show')) {
        closeTaskTimeEditor(menu);
        return;
    }

    // The task list scrolls, so an editor kept inside it gets clipped by the
    // list's overflow boundary. Portal the open editor to body while editing.
    const placeholder = document.createComment(`time-editor:${targetId}`);
    menu.parentNode.insertBefore(placeholder, menu);
    document.body.appendChild(menu);
    menu.classList.add('is-portal', 'show');

    const triggerRect = event.currentTarget.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const gap = 8;
    const left = Math.max(8, Math.min(triggerRect.left, window.innerWidth - menuRect.width - 8));
    const belowTop = triggerRect.bottom + gap;
    const top = belowTop + menuRect.height <= window.innerHeight - 8
        ? belowTop
        : Math.max(8, triggerRect.top - menuRect.height - gap);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu._timeEditorPlaceholder = placeholder;
}

function closeTaskTimeEditor(menu) {
    if (!menu) return;
    menu.classList.remove('show', 'is-portal');
    menu.style.left = '';
    menu.style.top = '';
    const placeholder = menu._timeEditorPlaceholder;
    if (placeholder && placeholder.parentNode) {
        placeholder.parentNode.insertBefore(menu, placeholder);
        placeholder.remove();
    }
    delete menu._timeEditorPlaceholder;
}

function saveTaskTime(date, idx) {
    if (!dailyData[date] || !dailyData[date][idx]) return;
    const start = document.getElementById(`edit-st-time-${date}-${idx}`).value;
    const end = document.getElementById(`edit-en-time-${date}-${idx}`).value;
    if (!start) {
        notifyUser('TIME REQUIRED', 'Set a start time or clear the schedule.', 'warn');
        return;
    }
    dailyData[date][idx].startTime = start;
    if (end) dailyData[date][idx].endTime = end;
    else delete dailyData[date][idx].endTime;
    closeTaskTimeEditor(document.getElementById(`time-edit-${date}-${idx}`));
    sortTasks(date);
    save();
    rerenderDay(date);
    notifyUser('TIME UPDATED', 'Task schedule changed.', 'success');
}

function clearTaskTime(date, idx) {
    if (!dailyData[date] || !dailyData[date][idx]) return;
    delete dailyData[date][idx].startTime;
    delete dailyData[date][idx].endTime;
    closeTaskTimeEditor(document.getElementById(`time-edit-${date}-${idx}`));
    sortTasks(date);
    save();
    rerenderDay(date);
    notifyUser('TIME CLEARED', 'Task schedule removed.', 'success');
}

document.addEventListener('click', () => {
    document.querySelectorAll('.task-time-editor.show').forEach(closeTaskTimeEditor);
});

// A portaled editor is independent of the scrolling task list. Close it when
// the day cards move so it never remains detached from its task.
document.addEventListener('scroll', (event) => {
    const scroller = event.target;
    if (scroller && scroller.matches && scroller.matches('#daily-container, .card ul')) {
        document.querySelectorAll('.task-time-editor.show').forEach(closeTaskTimeEditor);
    }
}, true);


function editTask(date, idx, element) {
    const wasHabit = String(dailyData[date][idx].text || '').startsWith('🔄 ');
    let newText = toTitleCase(element.innerText.replace(/^❌\s*Missed:\s*/i, '').replace(/^MISSED:\s*/i, '').replace(/^🔄\s*/, '').trim());
    if (newText === "") { element.innerText = stripHabitPrefix(dailyData[date][idx].text); return; }
    dailyData[date][idx].text = wasHabit ? `🔄 ${newText}` : newText;
    normalizeDuplicateTasks(date);
    save(); 
    rerenderDay(date);
}

function cyclePriority(dot, date, idx) {
    let task = dailyData[date][idx]; const priorities = ['prio-high', 'prio-med', 'prio-low'];
    let currentIdx = priorities.indexOf(task.priority || 'prio-low'); task.priority = priorities[(currentIdx + 1) % priorities.length];
    sortTasks(date); save(); 
    // Priority changes the order, so full re-render is necessary here
    const ul = document.getElementById(`list-${date}`); ul.innerHTML = ''; dailyData[date].forEach((t, i) => renderTask(date, t, i));
}

function showCelebrationModal() {
    let modal = document.getElementById('celebModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'celebModal';
        modal.className = 'modal-overlay custom-celeb-overlay';
        modal.innerHTML = `
            <div class="modal-card celeb-card">
                <div class="celeb-icon-ring">${UI_ICONS.trophyLg}</div>
                <h2>All tasks complete</h2>
                <p id="celebMsgText" style="text-align:center; font-size: 0.85rem; line-height: 1.6; color: var(--text-secondary); margin: 4px 0 22px; font-weight: 400; white-space: pre-wrap;"></p>
                <button class="add-btn modal-footer-btn" style="background: var(--done-green);" onclick="closeModal('celebModal')">Keep going</button>
            </div>
        `;
        document.body.appendChild(modal);
    }
    document.getElementById('celebMsgText').innerText = settings.hundredPercentMsg;
    openModal('celebModal');
}

function handleCheck(date, idx, checkboxElement) {
    let task = dailyData[date][idx];
    if(task) {
        task.done = !task.done; 
        if(task.subtasks) task.subtasks.forEach(st => st.done = task.done);
        save(); 
        
        updateTaskElement(date, idx); // 🚀 Surgical update
        updateProgress(date); calculateStreak();

        let totalTasks = dailyData[date].length;
        let doneTasks = dailyData[date].filter(t => t.done).length;

        if (task.done && totalTasks > 0 && doneTasks === totalTasks) {
            runConfetti({ particleCount: 30, spread: 50, origin: { x: 0.2, y: 0.6 }, zIndex: 9999 }); 
            setTimeout(() => runConfetti({ particleCount: 30, spread: 50, origin: { x: 0.8, y: 0.6 }, zIndex: 9999 }), 200); 
            setTimeout(() => runConfetti({ particleCount: 50, spread: 70, origin: { x: 0.5, y: 0.5 }, zIndex: 9999 }), 400); 
            setTimeout(() => { showCelebrationModal(); }, 800);
        } else if (task.done) {
            runConfetti({ particleCount: 40, origin: { y: 0.8 }, colors: [settings.theme, '#10b981'] });
        }
    }
}

function removeSpecificTask(date, idx) { 
    const removed = dailyData[date][idx];
    dailyData[date].splice(idx, 1); const ul = document.getElementById(`list-${date}`); ul.innerHTML = '';
    dailyData[date].forEach((t, i) => renderTask(date, t, i)); updateProgress(date); save(); calculateStreak(); 
    setUndoAction('TASK DELETED', 'Restore this task?', () => {
        if (!dailyData[date]) dailyData[date] = [];
        dailyData[date].splice(Math.min(idx, dailyData[date].length), 0, removed);
        rerenderDay(date);
        save(); calculateStreak();
    });
}

async function removeDay(date) { 
    const confirmed = await showAppConfirm(
        'Remove day?',
        `Remove entire day: ${date}?`,
        { tone: 'danger', confirmText: 'Remove', cancelText: 'Cancel' }
    );
    if (confirmed) {
        delete dailyData[date]; delete dailyNotes[date];
        const card = document.getElementById(`card-${date}`);
        if (card) card.remove();
        save(); calculateStreak(); 
    }
}

function scrollTimeline(amount) { document.getElementById('daily-container').scrollBy({ left: amount, behavior: 'smooth' }); }

function addGoal(type) {
    const inp = document.getElementById(`in-${type}`);
    const value = inp.value.trim();
    if(!value) return;
    const saved = getGoals(type);
    saved.push({text: toTitleCase(value), done: false}); localStorage.setItem(type, JSON.stringify(saved));
    scheduleSyncToFirebase();
    renderGoal(type, toTitleCase(value), false, saved.length - 1); inp.value = "";
}

function renderGoal(type, text, done, idx) {
    const li = document.createElement('li');
    li.innerHTML = `
        <div class="custom-checkbox ${done ? 'checked' : ''}" onclick="handleGoalCheck('${type}', ${idx}, this)"></div> 
        <span class="task-text ${done ? 'done' : ''}" contenteditable="true" onblur="editGoal('${type}', ${idx}, this)" onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">${escapeHTML(text)}</span>
        <button class="task-del" onclick="removeGoal('${type}', ${idx}, this)" aria-label="Delete goal">${UI_ICONS.x}</button>
    `;
    document.getElementById(`list-${type}`).appendChild(li);
}

function editGoal(type, idx, element) {
    let saved = getGoals(type); let text = element.innerText.trim();
    if (text === "") { element.innerText = saved[idx].text; return; }
    saved[idx].text = toTitleCase(text); localStorage.setItem(type, JSON.stringify(saved)); scheduleSyncToFirebase();
}

function handleGoalCheck(type, idx, checkboxElement) {
    let saved = getGoals(type), g = saved[idx];
    if(g) {
        g.done = !g.done; checkboxElement.classList.toggle('checked', g.done);
        checkboxElement.nextElementSibling.classList.toggle('done', g.done);
        if(g.done) runConfetti({ particleCount: 80, spread: 100 }); 
        localStorage.setItem(type, JSON.stringify(saved)); scheduleSyncToFirebase();
    }
}

function removeGoal(type, idx) { 
    let saved = getGoals(type); saved.splice(idx, 1);
    localStorage.setItem(type, JSON.stringify(saved)); scheduleSyncToFirebase();
    const ul = document.getElementById(`list-${type}`); ul.innerHTML = '';
    saved.forEach((g, i) => renderGoal(type, g.text, g.done, i));
}

async function manualArchive() {
    const now = new Date(); let targetMonth = now.getMonth(), targetYear = now.getFullYear();
    if (targetMonth === 0) { targetMonth = 12; targetYear -= 1; }
    const monthLabel = new Date(targetYear, targetMonth - 1).toLocaleString('default', { month: 'long', year: 'numeric' }).toUpperCase();
    
    const confirmed = await showAppConfirm(
        `Archive ${toTitleCase(monthLabel)}?`,
        'Generate a monthly report. Your daily timeline cards will NOT be deleted.',
        { tone: 'info', confirmText: 'Generate', cancelText: 'Cancel' }
    );
    if (!confirmed) return;

    let totalTasks = 0, completedTasks = 0, daysFound = 0;
    let totalSubtasks = 0, completedSubtasks = 0; 
    let executableTotal = 0, executableCompleted = 0; 
    let prioStats = { high: {tot:0, done:0}, med: {tot:0, done:0}, low: {tot:0, done:0} };
    let dailyPercents = [];

    Object.keys(dailyData).sort().forEach(dateStr => {
        const d = parseLocalDate(dateStr);
        if (d.getMonth() + 1 === targetMonth && d.getFullYear() === targetYear) {
            daysFound++; 
            let tasksThisDay = dailyData[dateStr];
            let dayTot = tasksThisDay.length;
            
            if(dayTot > 0) {
                let dailyPercent = 0;
                let weightPerTask = 100 / dayTot;

                tasksThisDay.forEach(t => { 
                    totalTasks++; 
                    let p = t.priority || 'prio-low';
                    let pKey = p === 'prio-high' ? 'high' : (p === 'prio-med' ? 'med' : 'low');
                    prioStats[pKey].tot++;
                    
                    if (t.done) { completedTasks++; prioStats[pKey].done++; } 
                    
                    if(t.subtasks && t.subtasks.length > 0) {
                        let doneSubCount = 0;
                        t.subtasks.forEach(st => {
                            totalSubtasks++;
                            executableTotal++; 
                            if(st.done) {
                                completedSubtasks++;
                                executableCompleted++;
                                doneSubCount++;
                            }
                        });
                        dailyPercent += ((doneSubCount / t.subtasks.length) * weightPerTask);
                    } else {
                        executableTotal++; 
                        if(t.done) {
                            executableCompleted++;
                            dailyPercent += weightPerTask;
                        }
                    }
                });
                dailyPercents.push(Math.round(dailyPercent));
            } else {
                dailyPercents.push(0);
            }
        }
    });

    if (daysFound > 0) {
        const perc = executableTotal === 0 ? 0 : Math.round((executableCompleted / executableTotal) * 100);
        const avgTasksPerDay = (executableTotal / daysFound).toFixed(1);

        reports.push({ 
            id: Date.now(), month: monthLabel, stats: `${perc}% DONE`, details: `${executableCompleted}/${executableTotal} ACTIONS`, 
            advanced: { prioStats, totalTasks, completedTasks, totalSubtasks, completedSubtasks, daysFound, avgTasksPerDay, dailyPercents }
        });
        localStorage.setItem('vibeReports', JSON.stringify(reports)); save(); renderReports(); calculateStreak(); 
        showAppAlert('Archive Ready', `${toTitleCase(monthLabel)} was archived successfully.`, 'success');
    } else { showAppAlert('No Data Found', 'No tasks were found for the previous month.', 'info'); }
}

async function removeReport(id) {
    const confirmed = await showAppConfirm(
        'Delete archive?',
        'This monthly report will be permanently removed.',
        { tone: 'danger', confirmText: 'Delete', cancelText: 'Cancel' }
    );
    if (!confirmed) return;
    reports = reports.filter(r => Number(r.id) !== Number(id)); localStorage.setItem('vibeReports', JSON.stringify(reports));
    scheduleSyncToFirebase(); renderReports();
}

function renderReports() {
    const reportArea = document.getElementById('report-list');
    if (reports.length === 0) {
        reportArea.innerHTML = `
            <div class="card-empty-state">
                <div class="empty-icon-badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                        <rect width="20" height="5" x="2" y="3" rx="1"></rect>
                        <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"></path>
                        <path d="M10 12h4"></path>
                    </svg>
                </div>
                <div class="empty-title">No archives yet</div>
                <div class="empty-hint">Generate a report for last month anytime</div>
            </div>`;
        return;
    }
    reportArea.innerHTML = reports.filter(r => Number.isFinite(Number(r.id))).map(r => {
        const reportId = Number(r.id);
        return `
        <div class="report-summary-row" onclick="viewReport(${reportId})">
            <div>
                <div class="report-summary-month">${escapeHTML(toTitleCase(r.month))}</div>
                <div class="report-summary-meta">
                    <span class="report-summary-stat">${escapeHTML(toTitleCase(r.stats))}</span>
                    <span class="report-summary-details">${escapeHTML(String(r.details || '').toLowerCase())}</span>
                </div>
            </div>
            <button class="task-del" onclick="event.stopPropagation(); removeReport(${reportId})" aria-label="Delete report">${UI_ICONS.x}</button>
        </div>
    `;
    }).join('');
}

function viewReport(id) {
    const r = reports.find(rep => Number(rep.id) === Number(id)); if (!r) return;
    document.getElementById('reportModalTitle').innerText = `${toTitleCase(r.month)} Report`;
    
    const detailsParts = String(r.details || '0/0 ACTIONS').split('/');
    let avgTasks = r.advanced && r.advanced.avgTasksPerDay ? escapeHTML(r.advanced.avgTasksPerDay) : "-";
    let completedActions = detailsParts[0] || '0';
    let totalActions = detailsParts[1] ? detailsParts[1].split(' ')[0] : '0';
    let missedActions = parseInt(totalActions) - parseInt(completedActions);
    const safeStats = escapeHTML(String(r.stats || '').replace(/\s*DONE/i, ''));
    const safeCompletedActions = escapeHTML(completedActions);
    const safeMissedActions = escapeHTML(Number.isNaN(missedActions) ? 0 : missedActions);
    
    let content = `<div class="report-metrics-bar">
        <div class="report-metric-box"><div class="report-metric-val" style="color:var(--primary);">${safeStats}</div><div class="report-metric-lbl">Efficiency</div></div>
        <div class="report-metric-box"><div class="report-metric-val" style="color:var(--done-green);">${safeCompletedActions}</div><div class="report-metric-lbl">Actions done</div></div>
        <div class="report-metric-box"><div class="report-metric-val" style="color:var(--high);">${safeMissedActions}</div><div class="report-metric-lbl">Missed</div></div>
        <div class="report-metric-box"><div class="report-metric-val" style="color:var(--med);">${avgTasks}</div><div class="report-metric-lbl">Avg / day</div></div>
    </div>`;

    if (r.advanced) {
        let tSub = safeNumber(r.advanced.totalSubtasks);
        let cSub = safeNumber(r.advanced.completedSubtasks);
        const completedTasks = safeNumber(r.advanced.completedTasks);
        const totalTasks = safeNumber(r.advanced.totalTasks);
        
        content += `
        <div class="report-split-row">
            <div class="report-split-box">
                <div class="report-split-lbl">Main tasks</div>
                <div class="report-split-val" style="color:var(--primary);">${completedTasks} <span>/ ${totalTasks}</span></div>
            </div>
            <div class="report-split-box">
                <div class="report-split-lbl">Subtasks completed</div>
                <div class="report-split-val" style="color:var(--done-green);">${cSub} <span>/ ${tSub}</span></div>
            </div>
        </div>`;

        const rawP = r.advanced.prioStats || {};
        const p = {
            high: { done: safeNumber(rawP.high && rawP.high.done), tot: safeNumber(rawP.high && rawP.high.tot) },
            med: { done: safeNumber(rawP.med && rawP.med.done), tot: safeNumber(rawP.med && rawP.med.tot) },
            low: { done: safeNumber(rawP.low && rawP.low.done), tot: safeNumber(rawP.low && rawP.low.tot) }
        };
        const hPerc = p.high.tot ? Math.round((p.high.done/p.high.tot)*100) : 0;
        const mPerc = p.med.tot ? Math.round((p.med.done/p.med.tot)*100) : 0;
        const lPerc = p.low.tot ? Math.round((p.low.done/p.low.tot)*100) : 0;
        content += `<h3 class="report-section-label">Priority breakdown</h3>
        <div class="report-prio-grid">
            <div class="report-prio-box report-prio-high">
                <strong>High</strong>${p.high.done}/${p.high.tot} <span>(${hPerc}%)</span>
            </div>
            <div class="report-prio-box report-prio-med">
                <strong>Med</strong>${p.med.done}/${p.med.tot} <span>(${mPerc}%)</span>
            </div>
            <div class="report-prio-box report-prio-low">
                <strong>Low</strong>${p.low.done}/${p.low.tot} <span>(${lPerc}%)</span>
            </div>
        </div>`;

        if (Array.isArray(r.advanced.dailyPercents) && r.advanced.dailyPercents.length > 0) {
            let dp = r.advanced.dailyPercents.map(perc => Math.max(0, Math.min(100, safeNumber(perc))));
            let svgW = 400, svgH = 110;
            let barTotalW = dp.length > 0 ? svgW / dp.length : 0;
            let barW = barTotalW * 0.68; 
            if(barW > 14) barW = 14; 
            
            let bars = "";
            dp.forEach((perc, i) => {
                let barH = (perc / 100) * svgH;
                if (barH < 2.5) barH = 2.5; 
                let x = (i * barTotalW) + (barTotalW / 2) - (barW / 2);
                let y = svgH - barH;
                
                bars += `<rect x="${x}" y="${y}" width="${barW}" height="${barH}" fill="${perc === 0 ? 'rgba(255,255,255,0.08)' : 'var(--primary)'}" rx="4" style="cursor:pointer; transition: fill 0.18s ease;" onmouseover="this.setAttribute('fill', 'var(--done-green)')" onmouseout="this.setAttribute('fill', '${perc === 0 ? 'rgba(255,255,255,0.08)' : 'var(--primary)'}')"><title>Day ${i+1}: ${perc}%</title></rect>`;
            });

            let gridLines = "";
            [100, 75, 50, 25, 0].forEach(p => {
                let yVal = svgH - (p / 100 * svgH);
                gridLines += `<line x1="0" y1="${yVal}" x2="${svgW}" y2="${yVal}" stroke="rgba(255,255,255,0.07)" stroke-width="1" stroke-dasharray="3,4"/>`;
                gridLines += `<text x="-10" y="${yVal + 3}" fill="rgba(244,244,245,0.44)" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="end" font-weight="500">${p}%</text>`;
            });

            content += `<h3 class="report-section-label">Daily consistency</h3>
            <div class="report-chart-card">
                <svg viewBox="-42 -10 450 128" style="width:100%; height:auto; overflow:visible; display:block;">
                    ${gridLines}
                    ${bars}
                </svg>
            </div>`;
        }

    } else { content += `<div class="empty-state">Advanced stats are only available for months archived after this update.</div>`; }
    
    document.getElementById('reportModalContent').innerHTML = content; openModal('reportModal');
}

function renderStats() {
    const content = document.getElementById('statsContent'); content.innerHTML = '';
    let chartData = []; let labels = []; let rowsHTML = '';
    for(let i=6; i>=0; i--) {
        let d = new Date(); d.setDate(d.getDate() - i); let dStr = dateKeyFromLocal(d);
        let perc = getDailyScore(dStr) ?? 0;
        const dayLabel = parseLocalDate(dStr).toLocaleDateString('en-US', {weekday: 'short'});
        chartData.push(perc); labels.push(dayLabel);
        rowsHTML += `
            <div class="stats-bar-row">
                <span class="stats-bar-day">${dayLabel}</span>
                <div class="stats-bar-track">
                    <div class="stats-bar-fill" style="width:${perc}%; background:${perc === 100 ? 'var(--done-green)' : 'var(--primary)'};"></div>
                </div>
                <span class="stats-bar-val">${perc}%</span>
            </div>
        `;
    }
    
    let svgWidth = 400, chartTop = 20, chartBottom = 200, chartH = chartBottom - chartTop;
    let xStep = svgWidth / 6, pathD = "", areaD = "", circles = "", xLabels = "";
    chartData.forEach((perc, index) => {
        let x = index * xStep;
        let y = chartBottom - (perc / 100 * chartH);
        pathD += index === 0 ? `M ${x} ${y} ` : `L ${x} ${y} `;
        areaD += index === 0 ? `M ${x} ${chartBottom} L ${x} ${y} ` : `L ${x} ${y} `;
        circles += `<circle cx="${x}" cy="${y}" r="4.5" fill="#111114" stroke="${perc === 100 ? 'var(--done-green)' : 'var(--primary)'}" stroke-width="2.2" style="cursor:pointer; transition: r 0.16s ease;" onmouseover="this.setAttribute('r', '7')" onmouseout="this.setAttribute('r', '4.5')"><title>${labels[index]}: ${perc}%</title></circle>`;
        xLabels += `<text x="${x}" y="226" fill="rgba(244,244,245,0.48)" font-size="11" font-family="Plus Jakarta Sans, sans-serif" text-anchor="middle" font-weight="500">${labels[index]}</text>`;
    });
    areaD += `L ${svgWidth} ${chartBottom} Z`;

    let gridLines = "";
    [100, 75, 50, 25, 0].forEach(p => {
        let yVal = chartBottom - (p / 100 * chartH);
        gridLines += `<line x1="0" y1="${yVal}" x2="${svgWidth}" y2="${yVal}" stroke="rgba(255,255,255,0.07)" stroke-width="1" stroke-dasharray="3,4"/>`;
        gridLines += `<text x="-10" y="${yVal + 3.5}" fill="rgba(244,244,245,0.42)" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end" font-weight="500">${p}%</text>`;
    });

    content.innerHTML = `
        <div class="stats-chart-wrap">
            <svg viewBox="-42 0 458 242" style="width:100%; max-width: 440px; overflow:visible;">
                <defs>
                    <linearGradient id="weeklyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" style="stop-color: var(--primary); stop-opacity: 0.24;" />
                        <stop offset="100%" style="stop-color: var(--primary); stop-opacity: 0.0;" />
                    </linearGradient>
                </defs>
                ${gridLines}
                <line x1="0" y1="${chartBottom}" x2="${svgWidth}" y2="${chartBottom}" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
                <path d="${areaD}" fill="url(#weeklyAreaGrad)" />
                <path d="${pathD}" stroke="var(--primary)" fill="none" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>
                ${circles}
                ${xLabels}
            </svg>
        </div>
        <div class="stats-bars-wrap">${rowsHTML}</div>
    `;
}

function persistExamCategories() {
    localStorage.setItem('vibeExamCategories', JSON.stringify(examCategories));
    scheduleSyncToFirebase();
}

function addExamCategory() {
    const name = toTitleCase(document.getElementById('examCategoryName').value.trim());
    const start = document.getElementById('examCategoryStart').value;
    const end = document.getElementById('examCategoryEnd').value;
    if (!name || !start || !end || start > end) {
        notifyUser('CHECK CATEGORY', 'Add a name and valid start/end dates.', 'error');
        return;
    }
    if (examCategories.some(category => category.name.toLowerCase() === name.toLowerCase())) {
        notifyUser('CATEGORY EXISTS', 'Choose a different category name.', 'error');
        return;
    }
    examCategories.push({ id: Date.now(), name, start, end });
    persistExamCategories();
    document.getElementById('examCategoryName').value = '';
    document.getElementById('examCategoryStart').value = '';
    document.getElementById('examCategoryEnd').value = '';
    renderExams();
}

function removeExamCategory(id) {
    examCategories = examCategories.filter(category => Number(category.id) !== Number(id));
    persistExamCategories();
    renderExams();
}

function categoryForExam(exam) {
    return examCategories.find(category => exam.date >= category.start && exam.date <= category.end) || null;
}

function addExam() {
    const name = toTitleCase(document.getElementById('examName').value.trim());
    const date = document.getElementById('examDate').value;
    if(!name || !date || Number.isNaN(parseLocalDate(date).getTime())) return;
    trackedExams.push({ id: Date.now(), name, date }); 
    localStorage.setItem('vibeExams', JSON.stringify(trackedExams)); 
    scheduleSyncToFirebase();
    document.getElementById('examName').value = ''; 
    document.getElementById('examDate').value = ''; 
    renderExams();
    checkUpcomingExamNotification();
}

function removeExam(id) {
    trackedExams = trackedExams.filter(e => Number(e.id) !== Number(id)); 
    localStorage.setItem('vibeExams', JSON.stringify(trackedExams)); 
    scheduleSyncToFirebase(); 
    renderExams();
}

function renderExams() {
    const container = document.getElementById('examList');
    const categoryList = document.getElementById('examCategoryList');
    if (categoryList) {
        const todayKey = dateKeyFromLocal(new Date());
        const visibleCategories = examCategories.filter(category => {
            const categoryExams = trackedExams.filter(exam => exam.date >= category.start && exam.date <= category.end);
            const allCategoryExamsCompleted = categoryExams.length > 0 && categoryExams.every(exam => exam.date < todayKey);
            return !allCategoryExamsCompleted;
        });
        categoryList.innerHTML = visibleCategories.length ? visibleCategories.map(category => `
            <div class="exam-category-manager-item"><span>${UI_ICONS.folder} <b>${escapeHTML(category.name)}</b><small>${escapeHTML(category.start)} → ${escapeHTML(category.end)}</small></span>
            <button class="task-del" aria-label="Delete ${escapeHTML(category.name)} category" onclick="removeExamCategory(${Number(category.id)})">${UI_ICONS.xSm}</button></div>`).join('') : `<div class="exam-category-empty">${examCategories.length ? 'Completed categories are in the trophy drawer.' : 'No categories yet.'}</div>`;
    }
    if(trackedExams.length === 0) { 
        container.innerHTML = `<p class="empty-state">No exams tracked yet.</p>`; 
        return; 
    }
    
    const today = new Date(); 
    today.setHours(0,0,0,0);
    
    let pending = [];
    let aced = [];

    trackedExams.forEach(exam => {
        if (!Number.isFinite(Number(exam.id))) return;
        exam.id = Number(exam.id);
        const examDate = parseLocalDate(exam.date);
        if (Number.isNaN(examDate.getTime())) return;
        const diffDays = Math.round((examDate - today) / (1000 * 60 * 60 * 24));
        
        exam.diffDays = diffDays;
        exam.examDateStr = examDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

        if (diffDays < 0) {
            aced.push(exam);
        } else {
            pending.push(exam);
        }
    });

    pending.sort((a, b) => a.diffDays - b.diffDays);
    aced.sort((a, b) => b.diffDays - a.diffDays);

    let html = "";

    if (aced.length > 0) {
        const uncategorized = aced.filter(exam => !categoryForExam(exam));
        html += `
        <details class="trophy-drawer">
            <summary>${UI_ICONS.trophy}<span>Completed (${aced.length})</span></summary>
            <div style="margin-top: 8px;">
                ${examCategories.map(category => {
                    const exams = aced.filter(exam => exam.date >= category.start && exam.date <= category.end);
                    if (!exams.length) return '';
                    return `<details class="trophy-category"><summary>${UI_ICONS.folder} ${escapeHTML(category.name)} <span>(${exams.length})</span></summary><div class="trophy-category-exams">${exams.map(exam => `
                <div class="trophy-exam-row">
                    <div>
                        <div class="trophy-exam-name">${escapeHTML(exam.name)}</div>
                        <div class="trophy-exam-date">${escapeHTML(exam.examDateStr)}</div>
                    </div>
                    <button class="task-del" onclick="removeExam(${exam.id})" aria-label="Remove exam">${UI_ICONS.x}</button>
                </div>`).join('')}</div></details>`;
                }).join('')}
                ${uncategorized.length ? `<details class="trophy-category"><summary>${UI_ICONS.folder} Other <span>(${uncategorized.length})</span></summary><div class="trophy-category-exams">${uncategorized.map(exam => `
                <div class="trophy-exam-row"><div><div class="trophy-exam-name">${escapeHTML(exam.name)}</div><div class="trophy-exam-date">${escapeHTML(exam.examDateStr)}</div></div><button class="task-del" onclick="removeExam(${exam.id})" aria-label="Remove exam">${UI_ICONS.x}</button></div>`).join('')}</div></details>` : ''}
            </div>
        </details>`;
    }

    if (pending.length > 0) {
        html += pending.map(exam => {
            let dTxt = exam.diffDays > 0 ? `${exam.diffDays}d left` : 'Today';
            let pillClass = exam.diffDays === 0 ? 'today' : 'upcoming';
            let borderCol = exam.diffDays === 0 ? 'var(--done-green)' : 'var(--primary)';
            const cat = categoryForExam(exam);

            return `
            <div class="entity-row" style="border-left-color: ${borderCol};">
                <div>
                    <div class="entity-title">${escapeHTML(exam.name)}</div>
                    <div class="entity-sub"><span>${escapeHTML(exam.examDateStr)}</span>${cat ? `<span>·</span>${UI_ICONS.folder}<span>${escapeHTML(cat.name)}</span>` : ''}</div>
                </div>
                <div style="display: flex; align-items: center; gap: 7px; flex-shrink: 0;">
                    <span class="exam-countdown-pill ${pillClass}">${dTxt}</span>
                    <button class="mini-tool-btn" onclick="generateExamStudyPlan(${exam.id})">Plan</button>
                    <button class="task-del" onclick="removeExam(${exam.id})" aria-label="Remove exam">${UI_ICONS.x}</button>
                </div>
            </div>`;
        }).join('');
    } else if (aced.length === 0) {
        html += `<p class="empty-state">No pending exams.</p>`;
    }

    container.innerHTML = html;
}

function rerenderDay(date) {
    const ul = document.getElementById(`list-${date}`);
    if (ul && dailyData[date]) {
        ul.innerHTML = '';
        sortTasks(date);
        dailyData[date].forEach((t, i) => renderTask(date, t, i));
        updateProgress(date);
    } else if (dailyData[date]) {
        const container = document.getElementById('daily-container');
        if (container) {
            container.innerHTML = '';
            Object.keys(dailyData).sort().forEach(d => renderDailyCard(d));
        }
    }
}

function setUndoAction(title, message, action) {
    undoAction = action;
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = 'toast warn undo-toast';
    toast.innerHTML = `<strong>${escapeHTML(title)}</strong><span>${escapeHTML(message)}</span><button onclick="runUndoAction()">Undo</button>`;
    region.appendChild(toast);
    setTimeout(() => {
        if (toast.isConnected) {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            setTimeout(() => toast.remove(), 200);
        }
        undoAction = null;
    }, 7000);
}

function runUndoAction() {
    if (typeof undoAction === 'function') undoAction();
    undoAction = null;
    document.querySelectorAll('.undo-toast').forEach(t => t.remove());
    notifyUser('RESTORED', 'The last action was undone.', 'success');
}

function openDayNote(date) {
    currentDayNoteDate = date;
    const input = document.getElementById('taskNotesInput');
    if (input) input.value = dailyNotes[date] || '';
    openModal('taskNotesModal');
}

function saveDayNote() {
    if (!currentDayNoteDate) return;
    const date = currentDayNoteDate;
    const note = document.getElementById('taskNotesInput').value.trim();
    if (note) dailyNotes[date] = note;
    else delete dailyNotes[date];
    save();
    const btn = document.querySelector(`#card-${date} .day-note-btn`);
    if (btn) btn.classList.toggle('has-note', Boolean(note));
    closeModal('taskNotesModal');
    notifyUser('NOTE SAVED', 'Day note updated.', 'success');
}

function recurringMatchesDate(rule, dateStr) {
    const d = parseLocalDate(dateStr);
    if (Number.isNaN(d.getTime())) return false;
    const day = d.getDay();
    if (rule.startDate && dateStr < rule.startDate) return false;
    if (rule.frequency === 'daily') return true;
    if (rule.frequency === 'weekdays') return day >= 1 && day <= 5;
    if (rule.frequency === 'weekly') return day === safeNumber(rule.weekday, 1);
    if (rule.frequency === 'custom') return safeArray(rule.days).map(Number).includes(day);
    return false;
}

function addRecurringTasksForDate(dateStr) {
    if (!dailyData[dateStr]) dailyData[dateStr] = [];
    recurringTasks.filter(rule => rule.active !== false && recurringMatchesDate(rule, dateStr)).forEach(rule => {
        if (!dailyData[dateStr].some(t => t.recurringId === rule.id || t.text === rule.text)) {
            dailyData[dateStr].push({ text: rule.text, priority: rule.priority || 'prio-med', done: false, recurringId: rule.id });
        }
    });
}

function applyRecurringTasksToPlanner() {
    let changed = false;
    Object.keys(dailyData).forEach(dateStr => {
        const before = dailyData[dateStr].length;
        addRecurringTasksForDate(dateStr);
        if (dailyData[dateStr].length !== before) changed = true;
    });
    if (changed) save();
}

function saveRecurringTasks() {
    localStorage.setItem('vibeRecurringTasks', JSON.stringify(recurringTasks));
    scheduleSyncToFirebase();
}

function addRecurringTask() {
    const text = toTitleCase(document.getElementById('recurringText').value.trim());
    if (!text) return;
    const frequency = document.getElementById('recurringFrequency').value;
    const days = [...document.querySelectorAll('.recurring-day:checked')].map(cb => Number(cb.value));
    const startDate = document.getElementById('recurringStart').value || dateKeyFromLocal(new Date());
    const start = parseLocalDate(startDate);
    if (frequency === 'custom' && days.length === 0) {
        notifyUser('DAYS REQUIRED', 'Choose at least one day for a custom recurring task.', 'warn');
        return;
    }
    if (recurringTasks.some(rule => normalizeTaskLabel(rule.text) === normalizeTaskLabel(text) && rule.frequency === frequency && rule.startDate === startDate)) {
        notifyUser('ALREADY EXISTS', 'That recurring task is already saved.', 'warn');
        return;
    }
    recurringTasks.push({
        id: Date.now(),
        text,
        frequency,
        days,
        weekday: days.length ? days[0] : (Number.isNaN(start.getTime()) ? new Date().getDay() : start.getDay()),
        priority: document.getElementById('recurringPriority').value,
        startDate,
        active: true
    });
    saveRecurringTasks();
    applyRecurringTasksToPlanner();
    openToolModal('recurring');
}

function removeRecurringTask(id) {
    recurringTasks = recurringTasks.filter(r => Number(r.id) !== Number(id));
    saveRecurringTasks();
    openToolModal('recurring');
}

function logFocusSession(minutes) {
    focusLog.push({ id: Date.now(), date: dateKeyFromLocal(new Date()), minutes: safeNumber(minutes, 25), mode: 'work' });
    localStorage.setItem('vibeFocusLog', JSON.stringify(focusLog.slice(-500)));
    scheduleSyncToFirebase();
}

function getTaskRows() {
    const rows = [];
    Object.keys(dailyData).sort().forEach(date => {
        safeArray(dailyData[date]).forEach((task, idx) => rows.push({ date, task, idx }));
    });
    return rows;
}

function openToolModal(type) {
    const title = document.getElementById('toolModalTitle');
    const content = document.getElementById('toolModalContent');
    if (!title || !content) return;
    const renderers = {
        brief: renderTodayBriefTool,
        search: renderSearchTool,
        calendar: renderCalendarTool,
        priority: renderPriorityTool,
        recurring: renderRecurringTool,
        templates: renderTemplatesTool,
        health: renderHealthTool
    };
    title.innerText = ({
        brief: 'Today Brief',
        search: 'Search Tasks',
        calendar: 'Calendar View',
        priority: 'Priority Dashboard',
        recurring: 'Recurring Tasks',
        templates: 'Templates',
        health: 'Data Health'
    })[type] || 'Tools';
    content.innerHTML = renderers[type] ? renderers[type]() : '';
    openModal('toolModal');
}

function renderTodayBriefTool() {
    const today = dateKeyFromLocal(new Date());
    const tasks = safeArray(dailyData[today]);
    const pending = tasks.filter(t => !t.done);
    const high = pending.filter(t => t.priority === 'prio-high');
    const timed = pending.filter(t => t.startTime).sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
    const focusToday = focusLog.filter(f => f.date === today).reduce((sum, f) => sum + safeNumber(f.minutes), 0);
    const nextExam = trackedExams.map(exam => {
        const examDate = parseLocalDate(exam.date);
        const base = parseLocalDate(today);
        return { ...exam, diff: Math.round((examDate - base) / 86400000) };
    }).filter(e => e.diff >= 0).sort((a, b) => a.diff - b.diff)[0];
    return `
        <div class="metric-grid">
            <div><strong>${pending.length}</strong><span>Pending</span></div>
            <div><strong>${high.length}</strong><span>High Priority</span></div>
            <div><strong>${focusToday}m</strong><span>Focus Today</span></div>
            <div><strong>${getDailyScore(today) ?? 0}%</strong><span>Progress</span></div>
        </div>
        <div class="tool-list">
            <div><b>Next timed task</b><span>${timed ? `${escapeHTML(stripHabitPrefix(timed.text))} at ${formatTime12h(timed.startTime)}` : 'No timed task pending.'}</span></div>
            <div><b>Closest exam</b><span>${nextExam ? `${escapeHTML(nextExam.name)} · ${nextExam.diff} day(s)` : 'No upcoming exam.'}</span></div>
        </div>
    `;
}

function renderSearchTool() {
    return `
        <div class="tool-actions">
            <input id="taskSearchInput" type="text" placeholder="Search tasks..." oninput="runTaskSearch()" style="flex:1;">
            <select id="taskSearchFilter" onchange="runTaskSearch()">
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="done">Done</option>
                <option value="missed">Missed</option>
                <option value="high">High</option>
                <option value="timed">Timed</option>
            </select>
        </div>
        <div id="taskSearchResults" class="tool-list">${renderTaskSearchResults('', 'all')}</div>
    `;
}

function runTaskSearch() {
    document.getElementById('taskSearchResults').innerHTML = renderTaskSearchResults(
        document.getElementById('taskSearchInput').value,
        document.getElementById('taskSearchFilter').value
    );
}

function renderTaskSearchResults(query, filter) {
    const today = dateKeyFromLocal(new Date());
    const q = String(query || '').trim().toLowerCase();
    const rows = getTaskRows().filter(({ date, task }) => {
        if (q && !String(task.text || '').toLowerCase().includes(q) && !String(task.note || '').toLowerCase().includes(q)) return false;
        if (filter === 'pending') return !task.done;
        if (filter === 'done') return task.done;
        if (filter === 'missed') return date < today && !task.done;
        if (filter === 'high') return task.priority === 'prio-high';
        if (filter === 'timed') return !!task.startTime;
        return true;
    }).slice(0, 80);
    if (rows.length === 0) return `<p class="empty-state">No matching tasks.</p>`;
    return rows.map(({ date, task }) => `
        <div onclick="jumpToDate('${date}')">
            <b>${escapeHTML(stripHabitPrefix(task.text))}</b>
            <span>${date}${task.startTime ? ` · ${formatTime12h(task.startTime)}` : ''}${task.done ? ' · Done' : ''}</span>
        </div>
    `).join('');
}

function jumpToDate(date) {
    closeModal('toolModal');
    const card = document.getElementById(`card-${date}`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
}

function renderCalendarTool() {
    const selected = document.getElementById('monthPicker').value || dateKeyFromLocal(new Date()).slice(0, 7);
    const [year, month] = selected.split('-').map(Number);
    const days = new Date(year, month, 0).getDate();
    let cells = '';
    for (let day = 1; day <= days; day++) {
        const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const score = getDailyScore(date);
        cells += `<button onclick="jumpToDate('${date}')" class="${date === dateKeyFromLocal(new Date()) ? 'active' : ''}"><b>${day}</b><span>${score === null ? '-' : score + '%'}</span></button>`;
    }
    return `<div class="calendar-grid">${cells}</div>`;
}

function renderPriorityTool() {
    const rows = getTaskRows().filter(({ task }) => task.priority === 'prio-high' && !task.done).slice(0, 80);
    if (rows.length === 0) return `<p class="empty-state">No open high-priority tasks.</p>`;
    return `<div class="tool-list">${rows.map(({ date, task }) => `
        <div onclick="jumpToDate('${date}')"><b>${escapeHTML(stripHabitPrefix(task.text))}</b><span>${date}${task.startTime ? ` · ${formatTime12h(task.startTime)}` : ''}</span></div>
    `).join('')}</div>`;
}

function renderRecurringTool() {
    const today = dateKeyFromLocal(new Date());
    return `
        <div class="tool-actions stacked">
            <input id="recurringText" type="text" placeholder="Recurring task name...">
            <div class="tool-actions">
                <select id="recurringFrequency"><option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option><option value="custom">Custom days</option></select>
                <select id="recurringPriority"><option value="prio-high">High</option><option value="prio-med" selected>Med</option><option value="prio-low">Low</option></select>
                <input id="recurringStart" type="date" value="${today}">
            </div>
            <div class="day-picker">
                ${['S','M','T','W','T','F','S'].map((d, i) => `<label><input class="recurring-day" type="checkbox" value="${i}">${d}</label>`).join('')}
            </div>
            <button class="add-btn" onclick="addRecurringTask()">Add recurring task</button>
        </div>
        <div class="tool-list">
            ${recurringTasks.length ? recurringTasks.map(r => `<div><b>${escapeHTML(r.text)}</b><span>${escapeHTML(toTitleCase(r.frequency || 'daily'))}</span><button onclick="removeRecurringTask(${Number(r.id)})">Remove</button></div>`).join('') : '<p class="empty-state">No recurring tasks yet.</p>'}
        </div>
    `;
}

function renderTemplatesTool() {
    const today = dateKeyFromLocal(new Date());
    return `
        <div class="tool-actions">
            <input id="templateName" type="text" placeholder="Template name..." style="flex:1;">
            <button class="add-btn" onclick="saveTemplateFromToday()">Save today</button>
        </div>
        <div class="tool-list">
            ${plannerTemplates.length ? plannerTemplates.map(t => `<div><b>${escapeHTML(t.name)}</b><span>${safeArray(t.tasks).length} task(s)</span><button onclick="applyTemplate(${Number(t.id)})">Apply</button><button onclick="removeTemplate(${Number(t.id)})">Remove</button></div>`).join('') : `<p class="empty-state">No templates yet. Save ${today} as your first template.</p>`}
        </div>
    `;
}

function saveTemplateFromToday() {
    const today = dateKeyFromLocal(new Date());
    const name = toTitleCase(document.getElementById('templateName').value.trim()) || `Template ${plannerTemplates.length + 1}`;
    const tasks = safeArray(dailyData[today]).map(t => ({ text: t.text, priority: t.priority || 'prio-med', startTime: t.startTime || '', endTime: t.endTime || '', note: t.note || '', subtasks: safeArray(t.subtasks).map(st => ({ text: st.text, done: false })) }));
    if (tasks.length === 0) {
        notifyUser('NO TASKS TO SAVE', 'Add at least one task today before saving a template.', 'warn');
        return;
    }
    plannerTemplates.push({ id: Date.now(), name, tasks });
    localStorage.setItem('vibeTemplates', JSON.stringify(plannerTemplates));
    scheduleSyncToFirebase();
    openToolModal('templates');
}

function applyTemplate(id) {
    const tpl = plannerTemplates.find(t => Number(t.id) === Number(id));
    const target = document.getElementById('datePicker').value || dateKeyFromLocal(new Date());
    if (!tpl) return;
    if (!dailyData[target]) dailyData[target] = [];
    safeArray(tpl.tasks).forEach(t => {
        mergeTaskIntoDate(target, { ...t, done: false, subtasks: safeArray(t.subtasks).map(st => ({ ...st, done: false })) });
    });
    sortTasks(target);
    save();
    rerenderDay(target);
    notifyUser('TEMPLATE APPLIED', `Added to ${target}.`, 'success');
}

function removeTemplate(id) {
    plannerTemplates = plannerTemplates.filter(t => Number(t.id) !== Number(id));
    localStorage.setItem('vibeTemplates', JSON.stringify(plannerTemplates));
    scheduleSyncToFirebase();
    openToolModal('templates');
}

function renderHealthTool() {
    const storageBytes = Object.keys(localStorage).reduce((sum, key) => sum + key.length + String(localStorage.getItem(key) || '').length, 0);
    const today = dateKeyFromLocal(new Date());
    return `
        <div class="metric-grid">
            <div><strong>${Object.keys(dailyData).length}</strong><span>Days</span></div>
            <div><strong>${getTaskRows().length}</strong><span>Tasks</span></div>
            <div><strong>${trackedExams.length}</strong><span>Exams</span></div>
            <div><strong>${Math.round(storageBytes / 1024)}KB</strong><span>Local Data</span></div>
        </div>
        <div class="tool-list">
            <div><b>Connection</b><span>${navigator.onLine ? 'Online' : 'Offline'}</span></div>
            <div><b>Cloud sync</b><span>${currentUser ? `Signed in as ${escapeHTML(currentUser.email)}` : 'Paused'}</span></div>
            <div><b>Today</b><span>${today}</span></div>
            <div><b>Focus sessions</b><span>${focusLog.length} saved</span></div>
        </div>
    `;
}

function openCommandPalette() {
    openModal('commandModal');
    renderCommandPalette();
    setTimeout(() => document.getElementById('commandInput').focus(), 80);
}

function commandList() {
    return [
        ['Add task today', () => { closeModal('commandModal'); scrollToToday(); const input = document.getElementById(`in-${dateKeyFromLocal(new Date())}`); if (input) input.focus(); }],
        ['Today brief', () => { closeModal('commandModal'); openToolModal('brief'); }],
        ['Search tasks', () => { closeModal('commandModal'); openToolModal('search'); }],
        ['Calendar view', () => { closeModal('commandModal'); openToolModal('calendar'); }],
        ['Priority dashboard', () => { closeModal('commandModal'); openToolModal('priority'); }],
        ['Recurring tasks', () => { closeModal('commandModal'); openToolModal('recurring'); }],
        ['Templates', () => { closeModal('commandModal'); openToolModal('templates'); }],
        ['Data health', () => { closeModal('commandModal'); openToolModal('health'); }],
        ['Focus timer', () => { closeModal('commandModal'); openModal('pomodoroModal'); }],
        ['Backup data', () => { closeModal('commandModal'); exportBackup(); }]
    ];
}

function renderCommandPalette() {
    const q = String(document.getElementById('commandInput')?.value || '').toLowerCase();
    const results = document.getElementById('commandResults');
    if (!results) return;
    const commands = commandList().filter(([label]) => label.toLowerCase().includes(q)).slice(0, 8);
    results.innerHTML = `<div class="tool-list command-list">${commands.map(([label], i) => `<div onclick="runCommand(${i})"><b>${escapeHTML(label)}</b><span>Open</span></div>`).join('')}</div>`;
    window.__visibleCommands = commands;
}

function runCommand(index) {
    const command = window.__visibleCommands && window.__visibleCommands[index];
    if (command) command[1]();
}

function handleCommandKey(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        runCommand(0);
    }
}

function generateExamStudyPlan(id) {
    const exam = trackedExams.find(e => Number(e.id) === Number(id));
    if (!exam) return;
    const today = parseLocalDate(dateKeyFromLocal(new Date()));
    const examDate = parseLocalDate(exam.date);
    const days = Math.max(1, Math.round((examDate - today) / 86400000));
    const totalSlots = Math.min(days, 14);
    for (let i = 0; i < totalSlots; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() + i);
        const key = dateKeyFromLocal(d);
        if (!dailyData[key]) dailyData[key] = [];
        const text = `${exam.name} Study Block ${i + 1}`;
        if (!dailyData[key].some(t => t.text === text)) {
            dailyData[key].push({ text, priority: i >= totalSlots - 3 ? 'prio-high' : 'prio-med', done: false, note: `Auto-generated study plan for ${exam.name}.` });
        }
    }
    save();
    const container = document.getElementById('daily-container');
    if (container) {
        container.innerHTML = '';
        Object.keys(dailyData).sort().forEach(d => renderDailyCard(d));
    }
    notifyUser('STUDY PLAN READY', `Created ${totalSlots} study block(s).`, 'success');
}

function exportBackup() {
    const backupData = {
        schemaVersion: 2,
        app: 'PRO_PLANNER',
        exportedAt: new Date().toISOString(),
        vibeProFinal: localStorage.getItem('vibeProFinal') || '{}',
        vibeDailyNotes: localStorage.getItem('vibeDailyNotes') || '{}',
        vibeReports: localStorage.getItem('vibeReports') || '[]',
        vibeExams: localStorage.getItem('vibeExams') || '[]',
        month: localStorage.getItem('month') || '[]',
        year: localStorage.getItem('year') || '[]',
        vibeSettings: localStorage.getItem('vibeSettings') || '{}',
        vibeNavOrder: localStorage.getItem('vibeNavOrder') || '[]',
        vibeHabits: localStorage.getItem('vibeHabits') || '[]',
        vibeRecurringTasks: localStorage.getItem('vibeRecurringTasks') || '[]',
        vibeTemplates: localStorage.getItem('vibeTemplates') || '[]',
        vibeFocusLog: localStorage.getItem('vibeFocusLog') || '[]'
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `PRO_PLANNER_BACKUP_${dateKeyFromLocal(new Date())}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}

function importBackup(event) {
    const file = event.target.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            const fallbacks = {
                vibeProFinal: '{}',
                vibeDailyNotes: '{}',
                vibeReports: '[]',
                vibeExams: '[]',
                month: '[]',
                year: '[]',
                vibeSettings: '{}',
                vibeNavOrder: '[]',
                vibeHabits: '[]',
                vibeRecurringTasks: '[]',
                vibeTemplates: '[]',
                vibeFocusLog: '[]'
            };
            Object.entries(fallbacks).forEach(([k, fallback]) => { 
                if(Object.prototype.hasOwnProperty.call(data, k)) localStorage.setItem(k, normalizeStoredJSON(data[k], fallback)); 
            });
            hydratePlannerState(); renderApp(true); scheduleSyncToFirebase();
            showAppAlert('Backup Restored', 'Your planner data has been restored.', 'success');
        } catch (err) { showAppAlert('Invalid Backup', 'That file could not be read as a valid backup.', 'error'); }
    }; reader.readAsText(file); event.target.value = '';
}
document.addEventListener('keydown', function(event) {
    if (event.ctrlKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openCommandPalette();
        return;
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'n') {
        event.preventDefault(); scrollToToday();
        const todayStr = dateKeyFromLocal(new Date());
        const inp = document.getElementById(`in-${todayStr}`); if (inp) inp.focus();
    }
    if (event.key === 'Escape') {
        if (typeof activeSubtaskDragCancel === 'function') { activeSubtaskDragCancel(); return; }
        if (activeDialogResolver) { resolveAppDialog(false); return; }
        document.querySelectorAll('.modal-overlay').forEach(m => { if(m.classList.contains('show')) closeModal(m.id); });
    }
});

function updateInstallButton() {
    const installBtn = document.getElementById('installAppBtn');
    if (!installBtn) return;
    installBtn.classList.toggle('hidden', !deferredInstallPrompt);
}

async function installApp() {
    if (!deferredInstallPrompt) {
        notifyUser('INSTALL UNAVAILABLE', 'Your browser is not offering install right now.', 'warn');
        return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    deferredInstallPrompt = null;
    updateInstallButton();
    if (choice && choice.outcome === 'accepted') {
        notifyUser('APP INSTALLING', 'PRO PLANNER is being added to this device.', 'success');
    }
}

function initConnectivityWatch() {
    if (!('onLine' in navigator)) return;
    const updateStatus = () => {
        const syncStatus = document.getElementById('syncStatus');
        if (syncStatus && !currentUser) {
            syncStatus.innerText = navigator.onLine ? 'Sync is paused.' : 'Offline. Local planner is active.';
        }
        notifyUser(navigator.onLine ? 'BACK ONLINE' : 'OFFLINE MODE', navigator.onLine ? 'Cloud sync can resume when you log in.' : 'Changes will stay on this device.', navigator.onLine ? 'success' : 'warn');
    };
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
}

function initInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
        updateInstallButton();
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        updateInstallButton();
        notifyUser('INSTALLED', 'PRO PLANNER is ready from your home screen.', 'success');
    });
}

function initPWAEnhancements() {
    initConnectivityWatch();
    initInstallPrompt();
}

if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
    });
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
            .then(reg => {
                console.log('Service Worker Registered!', reg);
                reg.update().catch(() => {});
                reg.addEventListener('updatefound', () => {
                    const worker = reg.installing;
                    if (!worker) return;
                    worker.addEventListener('statechange', () => {
                        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                            notifyUser('UPDATE READY', 'Reload the app to use the latest version.', 'success', 7000);
                        }
                    });
                });
            })
            .catch(err => console.log('Service Worker failed! ❌', err));
    });
}

function toggleSubtaskList(date, idx) {
    let task = dailyData[date][idx];
    task.stCollapsed = !task.stCollapsed;
    save();
    updateTaskElement(date, idx); // 🚀 Surgical update
}

function toggleSubtaskInput(date, idx) {
    const cont = document.getElementById(`st-in-cont-${date}-${idx}`);
    cont.classList.toggle('show');
    if(cont.classList.contains('show')) document.getElementById(`st-in-${date}-${idx}`).focus();
}

function addSubtask(date, idx) {
    const input = document.getElementById(`st-in-${date}-${idx}`);
    const text = toTitleCase(input.value.trim()); if(!text) return;
    
    if(!dailyData[date][idx].subtasks) dailyData[date][idx].subtasks = [];
    dailyData[date][idx].subtasks.push({ text: text, done: false });
    dailyData[date][idx].done = false; 
    dailyData[date][idx].stCollapsed = false; 
    
    normalizeDuplicateTasks(date);
    save(); 
    rerenderDay(date);
    updateProgress(date); calculateStreak();
}

function handleSubtaskCheck(date, tIdx, sIdx) {
    let st = dailyData[date][tIdx].subtasks[sIdx];
    st.done = !st.done;
    
    let allDone = dailyData[date][tIdx].subtasks.every(s => s.done);
    dailyData[date][tIdx].done = allDone; 
    
    save(); 
    updateTaskElement(date, tIdx); // 🚀 Surgical update
    updateProgress(date); calculateStreak();

    let totalTasks = dailyData[date].length;
    let doneTasks = dailyData[date].filter(t => t.done).length;

    if (st.done && allDone && totalTasks > 0 && doneTasks === totalTasks) {
        runConfetti({ particleCount: 30, spread: 50, origin: { x: 0.2, y: 0.6 }, zIndex: 9999 }); 
        setTimeout(() => runConfetti({ particleCount: 30, spread: 50, origin: { x: 0.8, y: 0.6 }, zIndex: 9999 }), 200); 
        setTimeout(() => runConfetti({ particleCount: 50, spread: 70, origin: { x: 0.5, y: 0.5 }, zIndex: 9999 }), 400); 
        
        setTimeout(() => {
            showCelebrationModal();
        }, 800);
    } else if (st.done) {
        runConfetti({ particleCount: 20, spread: 40 });
    }
}

function editSubtask(date, tIdx, sIdx, element) {
    let text = toTitleCase(element.innerText.trim());
    if (text === "") { element.innerText = dailyData[date][tIdx].subtasks[sIdx].text; return; }
    dailyData[date][tIdx].subtasks[sIdx].text = text; save();
    updateTaskElement(date, tIdx); // 🚀 Surgical update
}

function removeSubtask(date, tIdx, sIdx) {
    dailyData[date][tIdx].subtasks.splice(sIdx, 1);
    if(dailyData[date][tIdx].subtasks.length > 0) {
        let allDone = dailyData[date][tIdx].subtasks.every(s => s.done);
        dailyData[date][tIdx].done = allDone;
    }
    save(); 
    updateTaskElement(date, tIdx); // 🚀 Surgical update
    updateProgress(date); calculateStreak();
}

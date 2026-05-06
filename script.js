/* ═══════════════════════════════════════════
   DevFlow v2 — Main Script
   All state persisted to localStorage
═══════════════════════════════════════════ */

'use strict';

/* ── Storage helpers ────────────────────── */
const load = (key, def) => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; }
  catch { return def; }
};
const save = (key, val) => localStorage.setItem(key, JSON.stringify(val));

/* ── Date helpers ───────────────────────── */
const todayStr  = () => new Date().toISOString().slice(0, 10);
const dayOfWeek = (iso) => new Date(iso).getDay(); // 0=Sun
const addDays   = (iso, n) => {
  const d = new Date(iso); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10);
};
const isoFromDate = (d) => d.toISOString().slice(0, 10);

/* ─────────────────────────────────────────
   1. SIDEBAR / PANEL NAVIGATION
───────────────────────────────────────── */
const panelTitles = {
  dashboard: 'Dashboard',
  habits:    'Habits',
  goals:     'Weekly Goal',
  notes:     'Notes',
  bookmarks: 'Bookmarks',
};

function switchPanel(name) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item[data-panel]').forEach(b => b.classList.remove('active'));
  const panel = document.getElementById('panel-' + name);
  if (panel) panel.classList.add('active');
  document.querySelectorAll('.nav-item[data-panel="' + name + '"]').forEach(b => b.classList.add('active'));
  document.getElementById('panel-title').textContent = panelTitles[name] || name;
}

document.querySelectorAll('.nav-item[data-panel]').forEach(btn => {
  btn.addEventListener('click', () => {
    switchPanel(btn.dataset.panel);
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
  });
});

// Mobile sidebar toggle
document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

// Topbar date
(function setTopbarDate() {
  const d = new Date();
  const opts = { weekday: 'long', month: 'short', day: 'numeric' };
  document.getElementById('topbar-date').textContent = d.toLocaleDateString('en-US', opts);
})();

/* ─────────────────────────────────────────
   2. STATS (persistent counters)
───────────────────────────────────────── */
let stats = load('df_stats', { study: 124, streak: 12, tasks: 48, focus: 86 });

function renderStats() {
  animateCount('stat-study',  stats.study);
  animateCount('stat-streak', stats.streak);
  animateCount('stat-tasks',  stats.tasks);
  animateCount('stat-focus',  stats.focus);
}

function animateCount(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const unit = el.querySelector('.stat-unit');
  let cur = 0;
  const step = Math.ceil(target / 40);
  const tick = () => {
    cur = Math.min(cur + step, target);
    const unitHtml = unit ? unit.outerHTML : '';
    el.innerHTML = cur + unitHtml;
    if (cur < target) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

renderStats();

/* ─────────────────────────────────────────
   3. POMODORO TIMER
───────────────────────────────────────── */
let timerInterval = null;
let timeRemaining  = 25 * 60;
let totalTime      = 25 * 60;
let isRunning      = false;
let sessionsTodaySt = load('df_sessions_' + todayStr(), 0);

const timerText   = document.getElementById('timer-text');
const timerStatus = document.getElementById('timer-status');
const timerRing   = document.getElementById('timer-ring');
const startBtn    = document.getElementById('start-btn');
const pauseBtn    = document.getElementById('pause-btn');
const resetBtn    = document.getElementById('reset-btn');
const sessionNum  = document.getElementById('session-num');

const CIRCUMFERENCE = 2 * Math.PI * 86; // r=86

function updateTimerDisplay() {
  const m = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
  const s = (timeRemaining % 60).toString().padStart(2, '0');
  timerText.textContent = `${m}:${s}`;
  const offset = CIRCUMFERENCE - (timeRemaining / totalTime) * CIRCUMFERENCE;
  timerRing.style.strokeDashoffset = offset;
}

function setTimerMode(minutes, tabEl) {
  clearInterval(timerInterval);
  isRunning = false;
  startBtn.classList.remove('hidden');
  pauseBtn.classList.add('hidden');
  document.querySelectorAll('.ttab').forEach(t => t.classList.remove('active'));
  tabEl.classList.add('active');
  totalTime = minutes * 60;
  timeRemaining = totalTime;
  timerStatus.textContent = minutes === 25 ? 'Ready' : 'Break time';
  updateTimerDisplay();
}

document.querySelectorAll('.ttab').forEach(tab => {
  tab.addEventListener('click', () => setTimerMode(+tab.dataset.time, tab));
});

function startTimer() {
  if (isRunning) return;
  isRunning = true;
  startBtn.classList.add('hidden');
  pauseBtn.classList.remove('hidden');
  timerStatus.textContent = 'Focusing…';

  timerInterval = setInterval(() => {
    timeRemaining--;
    updateTimerDisplay();
    if (timeRemaining <= 0) {
      clearInterval(timerInterval);
      isRunning = false;
      timerStatus.textContent = 'Session complete!';
      startBtn.classList.remove('hidden');
      pauseBtn.classList.add('hidden');
      // Log session
      sessionsTodaySt++;
      save('df_sessions_' + todayStr(), sessionsTodaySt);
      sessionNum.textContent = sessionsTodaySt;
      // Update focus stat
      const activeTab = document.querySelector('.ttab.active');
      const mins = activeTab ? +activeTab.dataset.time : 25;
      stats.focus += mins;
      stats.study = Math.round(stats.focus / 60 * 10) / 10;
      save('df_stats', stats);
      renderStats();
      // Log to heatmap + focus chart
      logFocusMinutes(mins);
      logActivityToday();
      renderHeatmap();
      renderFocusChart();
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  isRunning = false;
  startBtn.classList.remove('hidden');
  pauseBtn.classList.add('hidden');
  timerStatus.textContent = 'Paused';
}

function resetTimer() {
  const activeTab = document.querySelector('.ttab.active');
  setTimerMode(activeTab ? +activeTab.dataset.time : 25, activeTab);
}

startBtn.addEventListener('click', startTimer);
pauseBtn.addEventListener('click', pauseTimer);
resetBtn.addEventListener('click', resetTimer);
sessionNum.textContent = sessionsTodaySt;
updateTimerDisplay();

/* ─────────────────────────────────────────
   4. PRIORITY TASK LIST
───────────────────────────────────────── */
let tasks = load('df_tasks', []);

const taskForm     = document.getElementById('task-form');
const taskInput    = document.getElementById('task-input');
const taskPriority = document.getElementById('task-priority');
const taskDue      = document.getElementById('task-due');
const taskSort     = document.getElementById('task-sort');
const taskListEl   = document.getElementById('task-list');
const taskEmpty    = document.getElementById('task-empty');
const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const currentDate  = document.getElementById('current-date');

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const PRIORITY_EMOJI = { high: '🔴', medium: '🟡', low: '🟢' };

// Set date badge
currentDate.textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

function sortedTasks() {
  const mode = taskSort.value;
  const copy = [...tasks];
  if (mode === 'priority') copy.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  else if (mode === 'due') copy.sort((a, b) => {
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due.localeCompare(b.due);
  });
  return copy;
}

function renderTasks() {
  taskListEl.innerHTML = '';
  const today = todayStr();
  const sorted = sortedTasks();

  if (sorted.length === 0) {
    taskEmpty.classList.remove('hidden');
  } else {
    taskEmpty.classList.add('hidden');
    sorted.forEach(task => {
      const overdue = task.due && task.due < today && !task.completed;
      const li = document.createElement('li');
      li.className = 'task-item' + (task.completed ? ' completed' : '') + (overdue ? ' overdue' : '');
      li.innerHTML = `
        <div class="task-checkbox"></div>
        <span class="priority-dot">${PRIORITY_EMOJI[task.priority] || '🟡'}</span>
        <span class="task-text">${escHtml(task.text)}</span>
        ${task.due ? `<span class="task-due-label">${task.due}</span>` : ''}
        <button class="task-delete" aria-label="Delete"><i class="ph ph-trash"></i></button>
      `;
      const cb = li.querySelector('.task-checkbox');
      if (task.completed) cb.innerHTML = '✓';
      cb.style.cssText = task.completed
        ? 'background:var(--purple);border-color:var(--purple);color:#fff;font-size:11px;'
        : '';

      li.querySelector('.task-text').addEventListener('click', () => {
        const idx = tasks.findIndex(t => t.id === task.id);
        if (idx !== -1) {
          tasks[idx].completed = !tasks[idx].completed;
          updateTaskStats();
          save('df_tasks', tasks);
          renderTasks();
          logActivityToday();
          renderHeatmap();
        }
      });
      li.querySelector('.task-checkbox').addEventListener('click', () => {
        const idx = tasks.findIndex(t => t.id === task.id);
        if (idx !== -1) {
          tasks[idx].completed = !tasks[idx].completed;
          updateTaskStats();
          save('df_tasks', tasks);
          renderTasks();
          logActivityToday();
          renderHeatmap();
        }
      });
      li.querySelector('.task-delete').addEventListener('click', () => {
        tasks = tasks.filter(t => t.id !== task.id);
        save('df_tasks', tasks);
        renderTasks();
      });

      taskListEl.appendChild(li);
    });
  }

  updateProgress();
}

function updateProgress() {
  const total = tasks.length;
  const done  = tasks.filter(t => t.completed).length;
  const pct   = total === 0 ? 0 : Math.round(done / total * 100);
  progressFill.style.width = pct + '%';
  progressText.textContent = pct + '%';
}

function updateTaskStats() {
  stats.tasks = tasks.filter(t => t.completed).length;
  save('df_stats', stats);
  renderStats();
}

taskForm.addEventListener('submit', e => {
  e.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return;
  tasks.push({
    id:        Date.now(),
    text,
    priority:  taskPriority.value,
    due:       taskDue.value || null,
    completed: false,
    addedAt:   todayStr(),
  });
  taskInput.value = '';
  taskDue.value   = '';
  save('df_tasks', tasks);
  renderTasks();
});

taskSort.addEventListener('change', renderTasks);
renderTasks();

/* ─────────────────────────────────────────
   5. ACTIVITY HEATMAP  (12 weeks)
───────────────────────────────────────── */
// activity[isoDate] = count of events (sessions + tasks completed)
let activity = load('df_activity', {});

function logActivityToday() {
  const key = todayStr();
  activity[key] = (activity[key] || 0) + 1;
  save('df_activity', activity);
}

function renderHeatmap() {
  const grid   = document.getElementById('heatmap-grid');
  const months = document.getElementById('heatmap-months');
  if (!grid) return;
  grid.innerHTML   = '';
  months.innerHTML = '';

  // Build 84 days (12 weeks), ending today
  const today  = new Date();
  const endDay = isoFromDate(today);

  // Start on the most recent Sunday that is <=84 days ago
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - 83);
  // Adjust back to Sunday
  startDate.setDate(startDate.getDate() - startDate.getDay());

  const days = [];
  let cur = new Date(startDate);
  while (isoFromDate(cur) <= endDay) {
    days.push(isoFromDate(cur));
    cur.setDate(cur.getDate() + 1);
  }

  // Max for scaling
  const counts = days.map(d => activity[d] || 0);
  const max    = Math.max(1, ...counts);

  // Month labels — one label per week column (16px wide = 13px cell + 3px gap)
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const totalCols  = Math.ceil(days.length / 7);
  let lastMonth    = -1;
  for (let col = 0; col < totalCols; col++) {
    const firstDayIdx = col * 7;
    if (firstDayIdx >= days.length) break;
    const d  = days[firstDayIdx];
    const mo = new Date(d).getMonth();
    const span = document.createElement('span');
    span.className = 'heatmap-month-label';
    span.style.width    = '16px';
    span.style.flexShrink = '0';
    if (mo !== lastMonth) {
      span.textContent = monthNames[mo];
      lastMonth = mo;
    }
    months.appendChild(span);
  }

  days.forEach(d => {
    const c   = activity[d] || 0;
    const lvl = c === 0 ? 0 : c <= max * 0.25 ? 1 : c <= max * 0.5 ? 2 : c <= max * 0.75 ? 3 : 4;
    const cell = document.createElement('div');
    cell.className = 'heat-cell';
    cell.style.background = `var(--heat-${lvl})`;
    cell.title = `${d}: ${c} event${c !== 1 ? 's' : ''}`;
    grid.appendChild(cell);
  });

  // Active days this month
  const thisMonth = todayStr().slice(0, 7);
  const activeDays = Object.keys(activity).filter(k => k.startsWith(thisMonth) && activity[k] > 0).length;
  document.getElementById('heatmap-active-days').textContent = `Active: ${activeDays} day${activeDays !== 1 ? 's' : ''} this month`;
}

renderHeatmap();

/* ─────────────────────────────────────────
   6. FOCUS STATS CHART  (7-day bar)
───────────────────────────────────────── */
let focusLog = load('df_focus_log', {}); // { isoDate: minutes }

function logFocusMinutes(mins) {
  const k = todayStr();
  focusLog[k] = (focusLog[k] || 0) + mins;
  save('df_focus_log', focusLog);
}

function renderFocusChart() {
  const chart = document.getElementById('focus-chart');
  if (!chart) return;
  chart.innerHTML = '';

  const days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push(isoFromDate(d));
  }

  const vals   = days.map(d => focusLog[d] || 0);
  const maxVal = Math.max(1, ...vals);
  const dayLabels = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const todayIso  = todayStr();

  let total = 0;
  days.forEach((d, i) => {
    const val  = vals[i];
    total     += val;
    const pct  = (val / maxVal) * 100;
    const wrap = document.createElement('div');
    wrap.className = 'bar-wrap';
    const bar = document.createElement('div');
    bar.className = 'bar' + (d === todayIso ? ' today' : '');
    bar.style.height = Math.max(pct, 2) + '%';
    bar.title = `${val} min`;
    const dayLbl = document.createElement('span');
    dayLbl.className = 'bar-day';
    dayLbl.textContent = dayLabels[new Date(d + 'T00:00:00').getDay()];
    const valLbl = document.createElement('span');
    valLbl.className = 'bar-val';
    valLbl.textContent = val > 0 ? val + 'm' : '';
    wrap.appendChild(valLbl);
    wrap.appendChild(bar);
    wrap.appendChild(dayLbl);
    chart.appendChild(wrap);
  });

  document.getElementById('chart-total').textContent = total + ' min total';
}

renderFocusChart();

/* ─────────────────────────────────────────
   7. HABIT TRACKER
───────────────────────────────────────── */
const DEFAULT_HABITS = [
  { id: 'gym',      name: 'Gym',              emoji: '🏋️' },
  { id: 'dsa',      name: 'DSA / LeetCode',   emoji: '🧠' },
  { id: 'project',  name: 'Build Project',    emoji: '🚀' },
  { id: 'read',     name: 'Read',             emoji: '📚' },
  { id: 'nosocial', name: 'No Social Media',  emoji: '🚫' },
];

// habitLog[isoDate][habitId] = true/false
let habitLog = load('df_habits', {});

function getHabitStreak(habitId) {
  let streak = 0;
  let d = todayStr();
  while (true) {
    if (habitLog[d] && habitLog[d][habitId]) {
      streak++;
      d = addDays(d, -1);
    } else {
      break;
    }
  }
  return streak;
}

function toggleHabit(habitId, date) {
  if (!habitLog[date]) habitLog[date] = {};
  habitLog[date][habitId] = !habitLog[date][habitId];
  save('df_habits', habitLog);
  renderHabitsPanel();
  renderHabitPreview();
  logActivityToday();
  renderHeatmap();
}

function renderHabitPreview() {
  const el = document.getElementById('habit-preview-list');
  if (!el) return;
  const today = todayStr();
  el.innerHTML = '';
  DEFAULT_HABITS.forEach(h => {
    const done    = !!(habitLog[today] && habitLog[today][h.id]);
    const streak  = getHabitStreak(h.id);
    const item    = document.createElement('div');
    item.className = 'habit-preview-item';
    item.innerHTML = `
      <div class="habit-cb ${done ? 'done' : ''}"></div>
      <span class="habit-name">${h.emoji} ${h.name}</span>
      <span class="habit-streak">${streak > 0 ? '🔥 ' + streak + 'd' : ''}</span>
    `;
    item.querySelector('.habit-cb').addEventListener('click', () => toggleHabit(h.id, today));
    el.appendChild(item);
  });
}

function renderHabitsPanel() {
  const grid  = document.getElementById('habits-grid');
  if (!grid) return;
  grid.innerHTML = '';
  const today = todayStr();

  // Build last 7 days
  const weekDays = [];
  for (let i = 6; i >= 0; i--) weekDays.push(addDays(today, -i));
  const dayLetters = ['S','M','T','W','T','F','S'];

  DEFAULT_HABITS.forEach(h => {
    const done   = !!(habitLog[today] && habitLog[today][h.id]);
    const streak = getHabitStreak(h.id);
    const card   = document.createElement('div');
    card.className = 'habit-card';

    const weekDots = weekDays.map(d => {
      const dayDone  = !!(habitLog[d] && habitLog[d][h.id]);
      const isToday  = d === today;
      const letter   = dayLetters[new Date(d + 'T00:00:00').getDay()];
      return `<div class="week-dot ${dayDone ? 'done' : ''} ${isToday ? 'today-dot' : ''}">${letter}</div>`;
    }).join('');

    card.innerHTML = `
      <div class="habit-card-top">
        <span class="habit-emoji">${h.emoji}</span>
        <div class="habit-card-info">
          <div class="habit-card-name">${h.name}</div>
          <div class="habit-card-streak">${streak > 0 ? '🔥 ' + streak + '-day streak' : 'No streak yet'}</div>
        </div>
        <div class="habit-big-cb ${done ? 'done' : ''}">${done ? '✓' : ''}</div>
      </div>
      <div class="habit-week-row">${weekDots}</div>
    `;
    card.querySelector('.habit-big-cb').addEventListener('click', () => toggleHabit(h.id, today));
    grid.appendChild(card);
  });
}

renderHabitPreview();
renderHabitsPanel();

// Goto habits link on preview card
document.getElementById('habits-goto').addEventListener('click', () => switchPanel('habits'));

/* ─────────────────────────────────────────
   8. WEEKLY GOAL PANEL
───────────────────────────────────────── */
let weeklyGoal = load('df_weekly_goal', { title: '', subtasks: [] });

const goalTitleInput = document.getElementById('goal-title-input');
const subtaskForm    = document.getElementById('subtask-form');
const subtaskInput   = document.getElementById('subtask-input');
const subtaskList    = document.getElementById('subtask-list');
const goalRing       = document.getElementById('goal-ring');
const goalPct        = document.getElementById('goal-pct');
const weekRange      = document.getElementById('week-range');

// Week range label
(function setWeekRange() {
  const today = new Date();
  const day   = today.getDay();
  const mon   = new Date(today); mon.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
  const sun   = new Date(mon);   sun.setDate(mon.getDate() + 6);
  const fmt   = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  weekRange.textContent = `${fmt(mon)} – ${fmt(sun)}`;
})();

goalTitleInput.value = weeklyGoal.title || '';

goalTitleInput.addEventListener('input', () => {
  weeklyGoal.title = goalTitleInput.value;
  save('df_weekly_goal', weeklyGoal);
});

function renderGoalRing() {
  const total = weeklyGoal.subtasks.length;
  const done  = weeklyGoal.subtasks.filter(s => s.done).length;
  const pct   = total === 0 ? 0 : Math.round(done / total * 100);
  const circ  = 2 * Math.PI * 50; // r=50
  const offset = circ - (pct / 100) * circ;
  goalRing.style.strokeDasharray  = circ;
  goalRing.style.strokeDashoffset = offset;
  goalPct.textContent = pct + '%';
}

function renderSubtasks() {
  subtaskList.innerHTML = '';
  weeklyGoal.subtasks.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'subtask-item' + (s.done ? ' done' : '');
    li.innerHTML = `
      <div class="task-checkbox" style="${s.done ? 'background:var(--purple);border-color:var(--purple);color:#fff;font-size:11px;' : ''}">
        ${s.done ? '✓' : ''}
      </div>
      <span class="subtask-text">${escHtml(s.text)}</span>
      <button class="task-delete" aria-label="Remove"><i class="ph ph-trash"></i></button>
    `;
    li.querySelector('.subtask-text').addEventListener('click', () => {
      weeklyGoal.subtasks[i].done = !weeklyGoal.subtasks[i].done;
      save('df_weekly_goal', weeklyGoal);
      renderSubtasks();
      renderGoalRing();
    });
    li.querySelector('.task-checkbox').addEventListener('click', () => {
      weeklyGoal.subtasks[i].done = !weeklyGoal.subtasks[i].done;
      save('df_weekly_goal', weeklyGoal);
      renderSubtasks();
      renderGoalRing();
    });
    li.querySelector('.task-delete').addEventListener('click', () => {
      weeklyGoal.subtasks.splice(i, 1);
      save('df_weekly_goal', weeklyGoal);
      renderSubtasks();
      renderGoalRing();
    });
    subtaskList.appendChild(li);
  });
  renderGoalRing();
}

subtaskForm.addEventListener('submit', e => {
  e.preventDefault();
  const text = subtaskInput.value.trim();
  if (!text) return;
  weeklyGoal.subtasks.push({ text, done: false });
  subtaskInput.value = '';
  save('df_weekly_goal', weeklyGoal);
  renderSubtasks();
});

renderSubtasks();

/* ─────────────────────────────────────────
   9. QUICK NOTES
───────────────────────────────────────── */
const notesArea  = document.getElementById('notes-area');
const notesSaved = document.getElementById('notes-saved');

notesArea.value = load('df_notes', '');

let notesSaveTimer;
notesArea.addEventListener('input', () => {
  notesSaved.textContent = '';
  clearTimeout(notesSaveTimer);
  notesSaveTimer = setTimeout(() => {
    save('df_notes', notesArea.value);
    notesSaved.textContent = 'Saved';
    setTimeout(() => { notesSaved.textContent = ''; }, 1500);
  }, 600);
});

/* ─────────────────────────────────────────
   10. RESOURCE BOOKMARKS
───────────────────────────────────────── */
let bookmarks = load('df_bookmarks', []);
const MAX_BOOKMARKS = 8;

const bookmarkForm  = document.getElementById('bookmark-form');
const bookmarkLabel = document.getElementById('bookmark-label');
const bookmarkUrl   = document.getElementById('bookmark-url');
const bookmarkChips = document.getElementById('bookmark-chips');
const bookmarkCount = document.getElementById('bookmark-count');

function renderBookmarks() {
  bookmarkChips.innerHTML = '';
  bookmarkCount.textContent = `${bookmarks.length} / ${MAX_BOOKMARKS}`;
  bookmarks.forEach((bm, i) => {
    const chip = document.createElement('a');
    chip.className = 'bookmark-chip';
    chip.href   = bm.url;
    chip.target = '_blank';
    chip.rel    = 'noopener';
    chip.innerHTML = `<i class="ph ph-link-simple"></i>${escHtml(bm.label)}<button class="chip-remove" aria-label="Remove">×</button>`;
    chip.querySelector('.chip-remove').addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      bookmarks.splice(i, 1);
      save('df_bookmarks', bookmarks);
      renderBookmarks();
    });
    bookmarkChips.appendChild(chip);
  });
}

bookmarkForm.addEventListener('submit', e => {
  e.preventDefault();
  if (bookmarks.length >= MAX_BOOKMARKS) {
    alert('Max 8 bookmarks reached. Remove one first.');
    return;
  }
  const label = bookmarkLabel.value.trim();
  const url   = bookmarkUrl.value.trim();
  if (!label || !url) return;
  bookmarks.push({ label, url });
  save('df_bookmarks', bookmarks);
  bookmarkLabel.value = '';
  bookmarkUrl.value   = '';
  renderBookmarks();
});

renderBookmarks();

/* ─────────────────────────────────────────
   11. DAILY STANDUP GENERATOR
───────────────────────────────────────── */
const standupText = document.getElementById('standup-text');
const genStandup  = document.getElementById('gen-standup');
const copyStandup = document.getElementById('copy-standup');

function generateStandup() {
  const done = tasks.filter(t => t.completed).map(t => `  • ${t.text}`).join('\n') || '  • (nothing completed yet)';
  const todo = tasks.filter(t => !t.completed).slice(0, 3).map(t => `  • ${t.text}`).join('\n') || '  • (no tasks pending)';
  const text = [
    `📅 Standup — ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`,
    ``,
    `Yesterday I…`,
    done,
    ``,
    `Today I'll…`,
    todo,
    ``,
    `Blockers:`,
    `  • None`,
  ].join('\n');
  standupText.value = text;
}

genStandup.addEventListener('click', generateStandup);

copyStandup.addEventListener('click', () => {
  if (!standupText.value) { generateStandup(); }
  navigator.clipboard.writeText(standupText.value).then(() => {
    copyStandup.innerHTML = '<i class="ph ph-check"></i> Copied!';
    setTimeout(() => { copyStandup.innerHTML = '<i class="ph ph-copy"></i> Copy'; }, 1800);
  });
});

// Pre-generate on load
generateStandup();

/* ─────────────────────────────────────────
   12. AMBIENT / DEEP FOCUS MODE
───────────────────────────────────────── */
const ambientBtn     = document.getElementById('ambient-btn');
const ambientOverlay = document.getElementById('ambient-overlay');
let ambientOn = false;

ambientBtn.addEventListener('click', () => {
  ambientOn = !ambientOn;
  document.body.classList.toggle('ambient-active', ambientOn);
  ambientOverlay.classList.toggle('hidden', !ambientOn);
  // Small delay so hidden is removed before opacity transitions
  if (ambientOn) {
    requestAnimationFrame(() => ambientOverlay.classList.add('visible'));
    document.getElementById('timer-card').querySelector('.timer-digits').parentElement.classList.add('ambient-pulse');
    ambientBtn.querySelector('span').textContent = 'Exit Focus';
    // Switch to dashboard so timer is visible
    switchPanel('dashboard');
  } else {
    ambientOverlay.classList.remove('visible');
    document.getElementById('timer-card').querySelector('.timer-digits').parentElement.classList.remove('ambient-pulse');
    ambientBtn.querySelector('span').textContent = 'Focus Mode';
  }
});

// Click overlay to exit ambient mode
ambientOverlay.addEventListener('click', () => {
  if (ambientOn) ambientBtn.click();
});

/* ─────────────────────────────────────────
   UTIL: XSS-safe HTML escape
───────────────────────────────────────── */
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* Wire streak update on page load (streak = consecutive days with activity) */
(function updateStreakStat() {
  let streak = 0;
  let d = todayStr();
  while (activity[d] && activity[d] > 0) {
    streak++;
    d = addDays(d, -1);
  }
  stats.streak = streak;
  save('df_stats', stats);
  renderStats();
})();

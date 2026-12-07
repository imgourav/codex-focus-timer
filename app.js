(() => {
  const STORAGE = { sessions: 'still.sessions', tasks: 'still.tasks', theme: 'still.theme' };
  const $ = (selector) => document.querySelector(selector);
  const display = $('#timer-display');
  const ring = $('#ring-progress');
  const startButton = $('#start-button');
  const startLabel = $('#start-label');
  const caption = $('#timer-caption');
  const modeLabel = $('#mode-label');
  const dialog = $('#custom-dialog');
  const inputMinutes = $('#custom-minutes');
  const CIRCUMFERENCE = 2 * Math.PI * 118;

  let mode = 'focus';
  let duration = 25 * 60;
  let remaining = duration;
  let deadline = null;
  let interval = null;
  let running = false;
  let customDuration = false;
  let toastTimeout;

  const readStorage = (key, fallback) => {
    try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); }
    catch { return fallback; }
  };
  const writeStorage = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

  const sessionCount = Number(readStorage(STORAGE.sessions, 0)) || 0;
  $('#session-count').textContent = sessionCount;

  let theme = readStorage(STORAGE.theme, null);
  if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const themeButton = $('#theme-toggle');
  const updateThemeLabel = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    themeButton.setAttribute('aria-label', `Switch to ${next} theme`);
    themeButton.title = `Switch to ${next} theme`;
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f4f3ef' : '#1c211c';
  };
  updateThemeLabel();
  themeButton.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    writeStorage(STORAGE.theme, theme);
    updateThemeLabel();
  });

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}<span>:</span>${secs}`;
  }
  function renderTimer() {
    display.innerHTML = formatTime(remaining);
    ring.style.strokeDasharray = CIRCUMFERENCE;
    ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - remaining / duration);
    document.title = `${Math.floor(remaining / 60).toString().padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')} — Still`;
  }
  function setMode(nextMode, custom = false, customSeconds = null) {
    stopTimer();
    mode = nextMode;
    customDuration = custom;
    duration = custom && customSeconds ? customSeconds : (mode === 'focus' ? 25 * 60 : 5 * 60);
    remaining = duration;
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      const active = !custom && tab.dataset.mode === mode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
    });
    modeLabel.textContent = mode === 'focus' ? 'TIME TO FOCUS' : 'A MOMENT TO RESET';
    $('#timer-heading').innerHTML = mode === 'focus' ? 'Make room<br>for <em>one thing.</em>' : 'Step away,<br><em>come back.</em>';
    startLabel.textContent = mode === 'focus' ? 'Start focus' : 'Start break';
    caption.textContent = custom ? `${Math.round(duration / 60)} MINUTE SESSION` : 'READY WHEN YOU ARE';
    renderTimer();
  }
  function stopTimer() {
    running = false;
    deadline = null;
    if (interval !== null) clearInterval(interval);
    interval = null;
    startButton.querySelector('.play-icon').textContent = '▶';
    if (startLabel.textContent.startsWith('Pause')) startLabel.textContent = mode === 'focus' ? 'Start focus' : 'Start break';
  }
  function notify(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 3000);
  }
  function playChime() {
    try {
      const audio = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22, 0.44].forEach((delay, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = [659.25, 783.99, 987.77][index];
        gain.gain.setValueAtTime(0.0001, audio.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.14, audio.currentTime + delay + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + delay + 0.65);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(audio.currentTime + delay);
        oscillator.stop(audio.currentTime + delay + 0.7);
      });
      setTimeout(() => audio.close(), 1500);
    } catch { /* Audio may be unavailable or disabled by the browser. */ }
  }
  function finishTimer() {
    stopTimer();
    remaining = 0;
    renderTimer();
    caption.textContent = 'SESSION COMPLETE';
    startLabel.textContent = mode === 'focus' ? 'Start focus' : 'Start break';
    if (mode === 'focus') {
      const total = (Number(readStorage(STORAGE.sessions, 0)) || 0) + 1;
      writeStorage(STORAGE.sessions, total);
      $('#session-count').textContent = total;
      notify('Focus session complete. Take a little break.');
    } else notify('Break complete. Ready when you are.');
    playChime();
  }
  function tick() {
    remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    renderTimer();
    if (remaining <= 0) finishTimer();
  }
  function toggleTimer() {
    if (running) {
      remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      stopTimer();
      caption.textContent = 'PAUSED — PICK UP WHENEVER';
      startButton.querySelector('.play-icon').textContent = '▶';
      startLabel.textContent = 'Resume';
      renderTimer();
    } else {
      if (remaining <= 0) remaining = duration;
      running = true;
      deadline = Date.now() + remaining * 1000;
      caption.textContent = 'A LITTLE TIME, JUST FOR YOU';
      startButton.querySelector('.play-icon').textContent = 'Ⅱ';
      startLabel.textContent = 'Pause session';
      tick();
      interval = setInterval(tick, 250);
    }
  }
  startButton.addEventListener('click', toggleTimer);
  $('#reset-button').addEventListener('click', () => {
    stopTimer();
    remaining = duration;
    caption.textContent = customDuration ? `${Math.round(duration / 60)} MINUTE SESSION` : 'READY WHEN YOU ARE';
    renderTimer();
  });
  document.querySelectorAll('.mode-tab').forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
  $('#custom-trigger').addEventListener('click', () => {
    inputMinutes.value = String(Math.max(1, Math.round(duration / 60)));
    dialog.showModal();
    inputMinutes.focus();
  });
  $('#dialog-close').addEventListener('click', () => dialog.close());
  $('#minutes-minus').addEventListener('click', () => { inputMinutes.value = Math.max(1, (Number(inputMinutes.value) || 1) - 1); });
  $('#minutes-plus').addEventListener('click', () => { inputMinutes.value = Math.min(180, (Number(inputMinutes.value) || 1) + 1); });
  $('#custom-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const minutes = Math.min(180, Math.max(1, Number.parseInt(inputMinutes.value, 10) || 25));
    setMode('focus', true, minutes * 60);
    dialog.close();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

  let tasks = readStorage(STORAGE.tasks, []);
  if (!Array.isArray(tasks)) tasks = [];
  const list = $('#task-list');
  function renderTasks() {
    list.replaceChildren();
    tasks.forEach((task) => {
      const item = document.createElement('li');
      item.className = `task-item${task.done ? ' done' : ''}`;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'task-check';
      checkbox.checked = Boolean(task.done);
      checkbox.setAttribute('aria-label', `Mark ${task.text} ${task.done ? 'not done' : 'done'}`);
      checkbox.addEventListener('change', () => {
        task.done = checkbox.checked;
        persistTasks();
      });
      const text = document.createElement('span');
      text.className = 'task-text';
      text.textContent = task.text;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-task';
      remove.setAttribute('aria-label', `Delete ${task.text}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        tasks = tasks.filter((candidate) => candidate.id !== task.id);
        persistTasks();
      });
      item.append(checkbox, text, remove);
      list.append(item);
    });
    $('#empty-state').hidden = tasks.length !== 0;
    $('#task-count').textContent = tasks.filter((task) => !task.done).length;
  }
  function persistTasks() {
    writeStorage(STORAGE.tasks, tasks);
    renderTasks();
  }
  $('#task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const field = $('#task-input');
    const text = field.value.trim();
    if (!text) { field.focus(); return; }
    tasks.push({ id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, text, done: false });
    field.value = '';
    persistTasks();
    field.focus();
  });
  renderTasks();
  renderTimer();
})();

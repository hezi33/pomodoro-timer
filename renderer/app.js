// ── Beep sound (generated programmatically) ──
function createBeepSound() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const sampleRate = ctx.sampleRate;
  const duration = 0.15;
  const freq = 880;
  const length = sampleRate * duration;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    data[i] = Math.sin(2 * Math.PI * freq * t) * Math.max(0, 1 - t / duration);
  }
  return buffer;
}

let beepBuffer = null;

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (!beepBuffer) beepBuffer = createBeepSound.call(ctx);
    const source = ctx.createBufferSource();
    source.buffer = beepBuffer;
    source.connect(ctx.destination);
    source.start();
  } catch (e) {
    // Audio not available
  }
}

// ── Config ──
function loadSettings() {
  try {
    const saved = localStorage.getItem('pomodoro-settings');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Merge with defaults for any missing keys
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (e) {
    // ignore corrupt data
  }
  return { ...DEFAULT_SETTINGS };
}

const DEFAULT_SETTINGS = {
  pomodoro: 25,
  shortBreak: 5,
  longBreak: 15,
  longBreakInterval: 4,
};

let settings = loadSettings();

function settingsToConfig(s) {
  return {
    pomodoro: s.pomodoro * 60,
    shortBreak: s.shortBreak * 60,
    longBreak: s.longBreak * 60,
    longBreakInterval: s.longBreakInterval,
  };
}

const CONFIG = settingsToConfig(settings);

// ── State ──
let state = {
  mode: 'pomodoro',         // 'pomodoro' | 'shortBreak' | 'longBreak'
  timeLeft: CONFIG.pomodoro,
  totalTime: CONFIG.pomodoro,
  isRunning: false,
  timerId: null,
  sessionCount: 0,
  currentPhase: 1,          // phase within current long-break cycle
};

// ── DOM References ──
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const minutesEl = $('#minutes');
const secondsEl = $('#seconds');
const startBtn = $('#startBtn');
const startBtnText = $('#startBtnText');
const resetBtn = $('#resetBtn');
const skipBtn = $('#skipBtn');
const modeTabs = $$('.tab');
const progressRing = $('.progress-ring__fill');
const sessionCountEl = $('#sessionCount');
const currentPhaseEl = $('#currentPhase');
const container = $('.container');
const timerDisplay = $('.timer-display');
const colon = $('.colon');

const CIRCUMFERENCE = 2 * Math.PI * 125; // ~785.4

// ── Functions ──

function getConfigTime(mode) {
  switch (mode) {
    case 'pomodoro': return CONFIG.pomodoro;
    case 'shortBreak': return CONFIG.shortBreak;
    case 'longBreak': return CONFIG.longBreak;
    default: return CONFIG.pomodoro;
  }
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return { m: String(m).padStart(2, '0'), s: String(s).padStart(2, '0') };
}

function getTimeString(seconds) {
  const { m, s } = formatTime(seconds);
  return `${m}:${s}`;
}

function updateDisplay() {
  const { m, s } = formatTime(state.timeLeft);
  minutesEl.textContent = m;
  secondsEl.textContent = s;
  updateProgress();
  updateTray();
}

function updateProgress() {
  const progress = state.timeLeft / state.totalTime;
  const offset = CIRCUMFERENCE * (1 - progress);
  progressRing.style.strokeDashoffset = offset;
}

function updateSessionInfo() {
  sessionCountEl.textContent = state.sessionCount;
  currentPhaseEl.textContent = state.currentPhase;
}

function updateTray() {
  if (window.electronAPI) {
    window.electronAPI.updateTray({
      mode: state.mode,
      timeLeft: getTimeString(state.timeLeft),
      isRunning: state.isRunning,
    });
  }
}

function setMode(mode, force = false) {
  if (state.isRunning && !force) return;

  state.mode = mode;
  state.totalTime = getConfigTime(mode);
  state.timeLeft = state.totalTime;
  stopTimer();
  updateDisplay();
  updateModeUI();

  // Update window title
  const modeNames = { pomodoro: '专注', shortBreak: '短休', longBreak: '长休' };
  document.title = `🍅 ${modeNames[mode]} — 番茄钟`;
  updateTray();
}

function updateModeUI() {
  modeTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.mode === state.mode);
  });

  // Update container class for color theming
  container.className = 'container';
  container.classList.add(`mode-${state.mode}`);
}

function startTimer() {
  if (state.isRunning) return;
  if (state.timeLeft <= 0) {
    resetTimer();
  }

  state.isRunning = true;
  colon.classList.add('running');
  state.timerId = setInterval(tick, 100);

  startBtn.classList.add('running');
  startBtn.querySelector('.play-icon').style.display = 'none';
  startBtn.querySelector('.pause-icon').style.display = 'block';
  startBtnText.textContent = '暂停';
  updateTray();
}

function pauseTimer() {
  state.isRunning = false;
  colon.classList.remove('running');
  clearInterval(state.timerId);
  state.timerId = null;

  startBtn.classList.remove('running');
  startBtn.querySelector('.play-icon').style.display = 'block';
  startBtn.querySelector('.pause-icon').style.display = 'none';
  startBtnText.textContent = '继续';
  updateTray();
}

function stopTimer() {
  state.isRunning = false;
  colon.classList.remove('running');
  clearInterval(state.timerId);
  state.timerId = null;

  startBtn.classList.remove('running');
  startBtn.querySelector('.play-icon').style.display = 'block';
  startBtn.querySelector('.pause-icon').style.display = 'none';
  startBtnText.textContent = '开始';
  timerDisplay.classList.remove('timer-complete');
  updateTray();
}

function toggleTimer() {
  if (state.isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function tick() {
  state.timeLeft--;
  updateDisplay();

  if (state.timeLeft <= 0) {
    finishTimer();
  }
}

function finishTimer() {
  pauseTimer();
  state.timeLeft = 0;
  updateDisplay();

  // Visual feedback
  timerDisplay.classList.add('timer-complete');
  setTimeout(() => timerDisplay.classList.remove('timer-complete'), 2000);

  // Sound
  playBeep();
  setTimeout(playBeep, 200);
  setTimeout(playBeep, 400);

  // Notification
  const messages = {
    pomodoro: { title: '🍅 专注完成！', body: '做得好！休息一下吧～' },
    shortBreak: { title: '☕ 休息结束', body: '继续专注下一个番茄！' },
    longBreak: { title: '🌿 长休结束', body: '充好电了，开始新的循环吧！' },
  };
  const msg = messages[state.mode];

  if (window.electronAPI) {
    window.electronAPI.sendNotification(msg);
  }

  // Handle session logic
  advanceToNextPhase();
}

function advanceToNextPhase() {
  if (state.mode === 'pomodoro') {
    state.sessionCount++;
    updateSessionInfo();

    // Decide next mode
    if (state.currentPhase >= CONFIG.longBreakInterval) {
      state.currentPhase = 1;
      setMode('longBreak', true);
    } else {
      setMode('shortBreak', true);
    }
    updateSessionInfo();
  } else {
    // After a break, go back to pomodoro
    if (state.mode === 'longBreak') {
      state.currentPhase = 1;
    } else {
      state.currentPhase++;
    }
    setMode('pomodoro', true);
    updateSessionInfo();
  }
}

function skipToNext() {
  // If running, stop and advance
  if (state.isRunning) {
    pauseTimer();
  }
  advanceToNextPhase();
}

function resetTimer() {
  stopTimer();
  state.timeLeft = state.totalTime;
  updateDisplay();
  timerDisplay.classList.remove('timer-complete');
}

// ── Keyboard shortcuts ──
document.addEventListener('keydown', (e) => {
  // Escape always works first, even in inputs (for closing modal)
  if (e.code === 'Escape') {
    if (settingsModal.classList.contains('open')) {
      closeSettings();
      e.preventDefault();
      return;
    }
    if (window.electronAPI) {
      window.electronAPI.closeWindow();
    }
    return;
  }

  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  // Space to toggle
  if (e.code === 'Space') {
    e.preventDefault();
    toggleTimer();
  }

  // R to reset
  if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) {
    resetTimer();
  }

  // N to skip
  if (e.code === 'KeyN' && !e.metaKey && !e.ctrlKey) {
    skipToNext();
  }

  // 1, 2, 3 for modes
  if (e.code === 'Digit1') setMode('pomodoro');
  if (e.code === 'Digit2') setMode('shortBreak');
  if (e.code === 'Digit3') setMode('longBreak');
});

// ── Event Listeners ──

// Mode tabs
modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    setMode(tab.dataset.mode);
  });
});

// Buttons
startBtn.addEventListener('click', toggleTimer);
resetBtn.addEventListener('click', resetTimer);
if (skipBtn) skipBtn.addEventListener('click', skipToNext);

// Titlebar buttons
document.getElementById('closeBtn')?.addEventListener('click', () => {
  if (window.electronAPI) {
    window.electronAPI.closeWindow();
  }
});

document.getElementById('minimizeBtn')?.addEventListener('click', () => {
  if (window.electronAPI) {
    window.electronAPI.minimizeWindow();
  }
});

// ── Settings Modal ──
const settingsModal = $('#settingsModal');
const settingsBtn = $('#settingsBtn');
const settingsCloseBtn = $('#settingsCloseBtn');
const settingsCancelBtn = $('#settingsCancelBtn');
const settingsSaveBtn = $('#settingsSaveBtn');

const settingInputs = {
  pomodoro: $('#settingPomodoro'),
  shortBreak: $('#settingShortBreak'),
  longBreak: $('#settingLongBreak'),
  longBreakInterval: $('#settingLongBreakInterval'),
};

function openSettings() {
  // Populate inputs with current settings
  settingInputs.pomodoro.value = settings.pomodoro;
  settingInputs.shortBreak.value = settings.shortBreak;
  settingInputs.longBreak.value = settings.longBreak;
  settingInputs.longBreakInterval.value = settings.longBreakInterval;
  settingsModal.classList.add('open');
}

function closeSettings() {
  settingsModal.classList.remove('open');
}

function saveSettings() {
  const newSettings = {
    pomodoro: Math.max(1, parseInt(settingInputs.pomodoro.value, 10) || DEFAULT_SETTINGS.pomodoro),
    shortBreak: Math.max(1, parseInt(settingInputs.shortBreak.value, 10) || DEFAULT_SETTINGS.shortBreak),
    longBreak: Math.max(1, parseInt(settingInputs.longBreak.value, 10) || DEFAULT_SETTINGS.longBreak),
    longBreakInterval: Math.max(1, parseInt(settingInputs.longBreakInterval.value, 10) || DEFAULT_SETTINGS.longBreakInterval),
  };

  // Save to localStorage
  settings = newSettings;
  try {
    localStorage.setItem('pomodoro-settings', JSON.stringify(settings));
  } catch (e) {
    // storage full or unavailable
  }

  // Update CONFIG
  const newConfig = settingsToConfig(settings);
  Object.assign(CONFIG, newConfig);

  // Recompute current mode's total time
  const wasRunning = state.isRunning;
  if (wasRunning) pauseTimer();

  state.totalTime = getConfigTime(state.mode);
  if (state.timeLeft > state.totalTime) {
    state.timeLeft = state.totalTime;
  }
  updateDisplay();
  updateSessionInfo();

  if (wasRunning) {
    // If we were counting down, resume with updated totalTime
    // but only if timeLeft > 0
    if (state.timeLeft > 0) {
      startTimer();
    }
  }

  closeSettings();
}

// Settings event listeners
settingsBtn?.addEventListener('click', openSettings);
settingsCloseBtn?.addEventListener('click', closeSettings);
settingsCancelBtn?.addEventListener('click', closeSettings);
settingsSaveBtn?.addEventListener('click', saveSettings);

// Close modal on overlay click
settingsModal?.addEventListener('click', (e) => {
  if (e.target === settingsModal) closeSettings();
});

// Auto-select input content on focus
Object.values(settingInputs).forEach((input) => {
  input?.addEventListener('focus', () => input.select());
});

// ── Init ──
setMode('pomodoro');
updateSessionInfo();
updateTray();

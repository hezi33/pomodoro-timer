const { app, BrowserWindow, Tray, Menu, nativeImage, Notification, ipcMain } = require('electron');
const path = require('path');

let mainWindow = null;
let tray = null;

// Create a simple colored tray icon programmatically
function createTrayIcon(color = '#ff6b8a') {
  const size = 22;
  const canvas = Buffer.alloc(size * size * 4);

  // Parse hex color
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const dx = x - size / 2;
      const dy = y - size / 2;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < size / 2 - 1) {
        // Filled circle
        canvas[offset] = r;
        canvas[offset + 1] = g;
        canvas[offset + 2] = b;
        canvas[offset + 3] = 255;
      } else if (dist < size / 2) {
        // Anti-aliased edge
        const alpha = Math.round((size / 2 - dist) * 255);
        canvas[offset] = r;
        canvas[offset + 1] = g;
        canvas[offset + 2] = b;
        canvas[offset + 3] = alpha;
      } else {
        canvas[offset] = 0;
        canvas[offset + 1] = 0;
        canvas[offset + 2] = 0;
        canvas[offset + 3] = 0;
      }
    }
  }

  return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 540,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    frame: false,
    backgroundColor: '#1a1a2e',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Hide instead of close
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function updateTrayMenu(timerData) {
  if (!tray) return;

  const modeNames = {
    pomodoro: '🍅 专注',
    shortBreak: '☕ 短休',
    longBreak: '🌿 长休',
  };

  const modeName = modeNames[timerData?.mode] || '番茄钟';
  const timeStr = timerData?.timeLeft ?? '--:--';
  const status = timerData?.isRunning ? '⏳ 进行中' : '⏸ 已暂停';

  let trayColor = '#ff6b8a';
  if (timerData?.mode === 'shortBreak') trayColor = '#4ecdc4';
  if (timerData?.mode === 'longBreak') trayColor = '#45b7d1';

  tray.setImage(createTrayIcon(trayColor));
  tray.setToolTip(`🍅 番茄钟 — ${timeStr}`);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: `${modeName} — ${timeStr}`,
      enabled: false,
    },
    {
      label: status,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: '显示窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray() {
  tray = new Tray(createTrayIcon());
  updateTrayMenu(null);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

// ── IPC Handlers ──

ipcMain.on('send-notification', (event, { title, body }) => {
  if (Notification.isSupported()) {
    const notification = new Notification({ title, body });
    notification.on('click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    notification.show();
  }
});

ipcMain.on('update-tray', (event, timerData) => {
  updateTrayMenu(timerData);
});

ipcMain.on('close-window', () => {
  mainWindow.hide();
});

ipcMain.on('minimize-window', () => {
  mainWindow.minimize();
});

// ── App Lifecycle ──

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
  }
});

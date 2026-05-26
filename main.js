const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let reminderWindow = null;
let tray = null;

let standingInterval = null;
let waterInterval = null;
let waterCount = 0;
let today = new Date().toDateString();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 500,
    height: 700,
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.loadFile('index.html');

  mainWindow.center();

  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, 'assets/icon.png');
    if (fs.existsSync(iconPath)) {
      tray = new Tray(iconPath);
    } else {
      const emptyIcon = nativeImage.createFromBuffer(Buffer.alloc(16 * 16 * 4));
      tray = new Tray(emptyIcon);
    }
  } catch (e) {
    console.log('Could not create tray:', e);
    return;
  }

  updateTrayMenu();
  tray.setToolTip('健康提醒');

  tray.on('double-click', () => {
    showMainWindow();
  });
}

function updateTrayMenu() {
  if (!tray) return;

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '打开主窗口',
      click: () => {
        showMainWindow();
      }
    },
    {
      label: '开机自启动',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (menuItem) => {
        app.setLoginItemSettings({
          openAtLogin: menuItem.checked
        });
        if (mainWindow) {
          mainWindow.webContents.send('auto-launch-updated', menuItem.checked);
        }
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function showMainWindow() {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  } else {
    createWindow();
  }
}

function checkNewDay() {
  const currentDay = new Date().toDateString();
  if (currentDay !== today) {
    today = currentDay;
    waterCount = 0;
    if (mainWindow) {
      mainWindow.webContents.send('water-count-updated', waterCount);
    }
  }
}

function isWorkday() {
  const d = new Date();
  const day = d.getDay();
  return day >= 1 && day <= 5;
}

function isWorkHours() {
  const d = new Date();
  const hour = d.getHours();
  return hour >= 9 && hour < 18;
}

function showStandingReminder() {
  checkNewDay();

  if (!isWorkday() || !isWorkHours()) {
    return;
  }

  showReminderWindow('standing');

  if (Notification.isSupported()) {
    new Notification({
      title: '站立提醒',
      body: '该站起来活动10分钟啦！'
    }).show();
  }
}

function showWaterReminder() {
  checkNewDay();

  if (waterCount >= 8) {
    return;
  }

  if (!isWorkday() || !isWorkHours()) {
    return;
  }

  showReminderWindow('water');

  if (Notification.isSupported()) {
    new Notification({
      title: '喝水提醒',
      body: `该喝水啦！这是今天第 ${waterCount + 1} 杯`
    }).show();
  }
}

function showReminderWindow(type) {
  if (reminderWindow) {
    reminderWindow.focus();
    return;
  }

  reminderWindow = new BrowserWindow({
    width: 400,
    height: 300,
    alwaysOnTop: true,
    skipTaskbar: true,
    frame: false,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  reminderWindow.loadFile('reminder.html');
  reminderWindow.webContents.send('reminder-type', type);

  reminderWindow.on('closed', () => {
    reminderWindow = null;
  });
}

function getTimeUntilNext(targetMinute, skipFirst = false) {
  const now = new Date();
  const target = new Date(now);
  target.setMinutes(targetMinute, 0, 0);

  if (target <= now) {
    target.setHours(target.getHours() + 1);
  }

  if (skipFirst) {
    const minutesUntilTarget = (target - now) / 1000 / 60;
    if (minutesUntilTarget < 5) {
      target.setHours(target.getHours() + 1);
    }
  }

  return target - now;
}

function startStandingReminder() {
  let isFirst = true;
  const scheduleNext = () => {
    const delay = getTimeUntilNext(50, isFirst);
    isFirst = false;
    standingInterval = setTimeout(() => {
      showStandingReminder();
      scheduleNext();
    }, delay);
  };
  scheduleNext();
}

function startWaterReminder() {
  let isFirst = true;
  const scheduleNext = () => {
    const delay = getTimeUntilNext(0, isFirst);
    isFirst = false;
    waterInterval = setTimeout(() => {
      showWaterReminder();
      scheduleNext();
    }, delay);
  };
  scheduleNext();
}

function startReminders() {
  stopReminders();
  startStandingReminder();
  startWaterReminder();
}

function stopReminders() {
  if (standingInterval) {
    clearTimeout(standingInterval);
    standingInterval = null;
  }
  if (waterInterval) {
    clearTimeout(waterInterval);
    waterInterval = null;
  }
}

app.whenReady().then(() => {
  createWindow();
  createTray();
  startReminders();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', (e) => {
  if (process.platform !== 'darwin') {
    e.preventDefault();
  }
});

app.setLoginItemSettings({
  openAtLogin: false
});

ipcMain.handle('get-status', () => {
  checkNewDay();
  return {
    waterCount,
    isRunning: standingInterval !== null,
    isWorkday: isWorkday(),
    isWorkHours: isWorkHours()
  };
});

ipcMain.handle('close-reminder', () => {
  if (reminderWindow) {
    reminderWindow.close();
  }
});

ipcMain.handle('drink-water', () => {
  waterCount++;
  if (mainWindow) {
    mainWindow.webContents.send('water-count-updated', waterCount);
  }
  if (reminderWindow) {
    reminderWindow.close();
  }
  return waterCount;
});

ipcMain.handle('snooze', (event, type) => {
  if (reminderWindow) {
    reminderWindow.close();
  }
  const snoozeTime = 5 * 60 * 1000;
  setTimeout(() => {
    showReminderWindow(type);
  }, snoozeTime);
});

ipcMain.handle('toggle-reminders', (event, enabled) => {
  if (enabled) {
    startReminders();
  } else {
    stopReminders();
  }
  return enabled;
});

ipcMain.handle('get-auto-launch', () => {
  return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle('set-auto-launch', (event, enabled) => {
  app.setLoginItemSettings({
    openAtLogin: enabled
  });
  updateTrayMenu();
  return enabled;
});

ipcMain.handle('close-window', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});

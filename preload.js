const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getStatus: () => ipcRenderer.invoke('get-status'),
  closeReminder: () => ipcRenderer.invoke('close-reminder'),
  drinkWater: () => ipcRenderer.invoke('drink-water'),
  snooze: (type) => ipcRenderer.invoke('snooze', type),
  toggleReminders: (enabled) => ipcRenderer.invoke('toggle-reminders', enabled),
  getAutoLaunch: () => ipcRenderer.invoke('get-auto-launch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('set-auto-launch', enabled),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  onReminderType: (callback) => ipcRenderer.on('reminder-type', (event, type) => callback(type)),
  onWaterCountUpdated: (callback) => ipcRenderer.on('water-count-updated', (event, count) => callback(count)),
  onAutoLaunchUpdated: (callback) => ipcRenderer.on('auto-launch-updated', (event, enabled) => callback(enabled))
});

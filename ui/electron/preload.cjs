const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('rbx', {
  isDesktop: true,
  platform: process.platform,
  init: () => ipcRenderer.invoke('rbx:init'),
  saveSettings: (patch) => ipcRenderer.invoke('rbx:saveSettings', patch),
  launch: (payload) => ipcRenderer.invoke('rbx:launch', payload),
  update: () => ipcRenderer.invoke('rbx:update'),
  checkUpdate: () => ipcRenderer.invoke('rbx:checkUpdate'),
  downloadRoblox: () => ipcRenderer.invoke('rbx:downloadRoblox'),
  resetFastFlags: () => ipcRenderer.invoke('rbx:resetFastFlags'),
  openRobloxFolder: () => ipcRenderer.invoke('rbx:openRobloxFolder'),
  dnsCatalog: () => ipcRenderer.invoke('rbx:dnsCatalog'),
  dnsCheck: (payload) => ipcRenderer.invoke('rbx:dnsCheck', payload),
  dnsCheckMany: (payload) => ipcRenderer.invoke('rbx:dnsCheckMany', payload),
  dnsApply: (payload) => ipcRenderer.invoke('rbx:dnsApply', payload),
  dnsStopClear: (payload) => ipcRenderer.invoke('rbx:dnsStopClear', payload),
  dnsReset: (payload) => ipcRenderer.invoke('rbx:dnsReset', payload),
  dnsCurrent: (payload) => ipcRenderer.invoke('rbx:dnsCurrent', payload),
  dnsAdapters: () => ipcRenderer.invoke('rbx:dnsAdapters'),
  dnsStatus: () => ipcRenderer.invoke('rbx:dnsStatus'),
  hostsStatus: () => ipcRenderer.invoke('rbx:hostsStatus'),
  hostsClear: () => ipcRenderer.invoke('rbx:hostsClear'),
  openDnsTestWindow: () => ipcRenderer.invoke('rbx:openDnsTestWindow'),
  copyText: (text) => ipcRenderer.invoke('rbx:copyText', text),
  watchdogKill: () => ipcRenderer.invoke('rbx:watchdogKill'),
  watchdogStop: () => ipcRenderer.invoke('rbx:watchdogStop'),
  openLogsFolder: () => ipcRenderer.invoke('rbx:openLogsFolder'),
  openExternal: (url) => ipcRenderer.invoke('rbx:openExternal', url),
  getLog: () => ipcRenderer.invoke('rbx:getLog'),
  onLogLine: (callback) => {
    const listener = (_event, line) => callback(line)
    ipcRenderer.on('rbx:log-line', listener)
    return () => ipcRenderer.removeListener('rbx:log-line', listener)
  },
})

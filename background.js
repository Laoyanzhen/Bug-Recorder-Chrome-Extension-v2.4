// background.js - 服务端状态管理
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ recording: false });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(['recording'], (res) => {
    if (res.recording === undefined) {
      chrome.storage.local.set({ recording: false });
    }
  });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'PING') {
    sendResponse({ status: 'ok' });
  }
  return true;
});
// background.js — MV3 service worker

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'formatNumber',
    title: 'Format Number',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'formatNumber' || !tab?.id) return;

  const msg = { action: 'formatFromSelection', text: info.selectionText };

  // Try sending to an already-injected content script first.
  // If the tab was open before the extension loaded, the content script won't
  // be present yet — catch that error, inject it, then retry once.
  chrome.tabs.sendMessage(tab.id, msg).catch(() => {
    chrome.scripting.executeScript(
      { target: { tabId: tab.id }, files: ['content.js'] },
      () => {
        if (chrome.runtime.lastError) return; // e.g. chrome:// pages — ignore
        chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
      }
    );
  });
});

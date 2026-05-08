// Open the side panel when the user clicks the extension action button
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ tabId: tab.id });
});

// Allow the side panel to stay open across tab navigation
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

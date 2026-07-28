chrome.storage.local.get("shijiImport", ({ shijiImport }) => {
  if (!shijiImport || Date.now() - shijiImport.createdAt > 10 * 60 * 1000) return;
  const deliver = () => window.postMessage({ type: "SHIJI_BROWSER_IMPORT", payload: shijiImport }, location.origin);
  deliver();
  setTimeout(deliver, 800);
  setTimeout(deliver, 1800);
  setTimeout(() => chrome.storage.local.remove("shijiImport"), 2500);
});

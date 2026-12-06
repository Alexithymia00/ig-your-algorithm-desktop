const STORAGE_KEY = "ig_your_algorithm_state_v1";

chrome.storage.local.get(STORAGE_KEY, (res) => {
  const data = res?.[STORAGE_KEY];
  if (data) {
    document.getElementById("more-count").textContent = String(data.moreOf?.length ?? 0);
    document.getElementById("less-count").textContent = String(data.lessOf?.length ?? 0);
  }
});

document.getElementById("open-btn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: "OPEN_YOUR_ALGORITHM" });
    window.close();
  }
});

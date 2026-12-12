// Service worker: menú contextual y apertura del panel lateral.
const MENU_SELECTION = "af-buscar-seleccion";
const MENU_PAGE = "af-analizar-pagina";

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_SELECTION, title: "🦉 Buscar antecedentes de «%s»", contexts: ["selection"] });
    chrome.contextMenus.create({ id: MENU_PAGE, title: "🦉 Analizar esta página con Academic Finder", contexts: ["page", "frame"] });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  // El panel debe abrirse dentro del gesto del usuario: primero abrir, luego guardar.
  if (tab?.windowId !== undefined) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined);
  if (info.menuItemId === MENU_SELECTION && info.selectionText) {
    await chrome.storage.local.set({ "af-incoming": { text: info.selectionText, origin: tab?.title || "Selección", url: tab?.url || "", at: Date.now() } });
  }
  if (info.menuItemId === MENU_PAGE && tab?.id) {
    await chrome.storage.local.set({ "af-incoming": { capturePage: true, tabId: tab.id, origin: tab.title || "Página", url: tab.url || "", at: Date.now() } });
  }
});

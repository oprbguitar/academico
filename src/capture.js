// Captura de texto desde la pestaña activa: selección, página web, Google Docs o PDF.
export const isExtension = typeof chrome !== "undefined" && Boolean(chrome.runtime?.id) && Boolean(chrome.tabs);

export async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

/** Debe llamarse directamente desde un clic (gesto del usuario). */
export function requestPageAccess() {
  return chrome.permissions.request({ origins: ["<all_urls>"] }).catch(() => false);
}

export async function capturePage({ tabId, selectionOnly = false } = {}) {
  const tab = tabId ? await chrome.tabs.get(tabId) : await activeTab();
  if (!tab?.url) throw new Error("No hay una pestaña activa para leer.");
  const url = tab.url;

  // Google Docs: se exporta como texto plano con la sesión del propio usuario.
  const docsId = url.match(/docs\.google\.com\/document\/d\/([\w-]+)/)?.[1];
  if (docsId && !selectionOnly) {
    const response = await fetch(`https://docs.google.com/document/d/${docsId}/export?format=txt`, { credentials: "include" });
    if (!response.ok) throw new Error("No se pudo leer el Google Doc (¿tienes permiso de lectura?).");
    return { text: await response.text(), origin: `Google Docs · ${tab.title}`, url };
  }

  // Visor de PDF de Chrome: no admite inyectar scripts.
  if (/\.pdf($|[?#])/i.test(url) || url.startsWith("chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai")) {
    throw new Error("PDF_VIEWER");
  }
  if (/^(chrome|edge|about|chrome-extension):/.test(url) || url.startsWith("https://chromewebstore.google.com")) {
    throw new Error("Chrome no permite leer esta página interna.");
  }

  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [selectionOnly],
    func: onlySelection => {
      const selection = String(window.getSelection?.() || "").trim();
      if (selection || onlySelection) return { text: selection, selection: true };
      const main = document.querySelector("article, main, [role=main]") || document.body;
      const meta = [...document.querySelectorAll("meta[name='citation_title'], meta[name='description'], meta[name='keywords']")].map(m => m.content).join(". ");
      return { text: `${document.title}. ${meta}\n${main.innerText}`.slice(0, 40000), selection: false };
    }
  });
  const value = result?.result || { text: "" };
  if (!value.text) throw new Error(selectionOnly ? "No hay texto seleccionado en la página." : "La página no tiene texto legible.");
  return { text: value.text, origin: `${value.selection ? "Selección" : "Página"} · ${tab.title}`, url };
}

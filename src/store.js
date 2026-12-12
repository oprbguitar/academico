// Estado persistente (chrome.storage.local en la extensión, localStorage en la web).
import { DEFAULT_SOURCES } from "./connectors/registry.js";

const KEY = "academic-finder-v3";
export const VERSION = 3;
const hasChrome = typeof chrome !== "undefined" && chrome.storage?.local;

export function emptyState() {
  return {
    version: VERSION,
    input: { text: "", origin: "", url: "" },
    analysis: null,
    selectedTerms: [],
    query: "",
    results: [],
    discarded: 0,
    sourceStatus: {},
    lastSearchAt: "",
    filters: { text: "", scope: "all", trust: "all", group: "all", openAccess: false, from: "", to: "", source: "all" },
    sort: "relevance",
    saved: [],
    extras: { query: "", images: [], projects: [], datasets: [], errors: {} },
    tutor: { answer: null, chat: [], explain: {} },
    history: [],
    settings: {
      sources: DEFAULT_SOURCES,
      provider: "none",
      keys: {},
      models: {},
      ollamaUrl: "http://localhost:11434",
      openalexKey: "",
      goals: { national: 5, international: 5, years: 5 },
      preferPeru: true,
      autoSearch: true,
      theme: "auto"
    }
  };
}

export async function load() {
  let value = null;
  try {
    value = hasChrome ? (await chrome.storage.local.get(KEY))[KEY] : JSON.parse(localStorage.getItem(KEY) || "null");
  } catch { value = null; }
  const base = emptyState();
  if (!value || value.version !== VERSION) return base;
  return {
    ...base, ...value,
    filters: { ...base.filters, ...value.filters },
    extras: { ...base.extras, ...value.extras },
    tutor: { ...base.tutor, ...value.tutor },
    settings: { ...base.settings, ...value.settings, goals: { ...base.settings.goals, ...value.settings?.goals } }
  };
}

let timer = null;
export function save(state) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      if (hasChrome) chrome.storage.local.set({ [KEY]: state });
      else localStorage.setItem(KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("No se pudo guardar el estado", error);
    }
  }, 250);
}

export function onIncoming(callback) {
  if (!hasChrome) return;
  const handle = value => { if (value) { chrome.storage.local.remove("af-incoming"); callback(value); } };
  chrome.storage.local.get("af-incoming").then(data => handle(data["af-incoming"]));
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes["af-incoming"]?.newValue) handle(changes["af-incoming"].newValue); });
}

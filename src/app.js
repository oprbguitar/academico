// Controlador principal: estado, eventos y flujo de búsqueda.
import { load, save, emptyState, onIncoming } from "./store.js";
import { extractKeywords, buildQuery } from "./core/keywords.js";
import { runSearch, applyFilters, sortResults } from "./core/search.js";
import { TYPE_GROUPS } from "./core/trust.js";
import { apa, bibtex, ris, csv, antecedentParagraph } from "./core/cite.js";
import { SOURCES } from "./connectors/registry.js";
import { searchImages, searchProjects, searchDatasets } from "./connectors/extras.js";
import { tutorInsights } from "./tutor/offline.js";
import { askAI, PROMPTS, buildContext, chromeAiStatus } from "./tutor/ai.js";
import { isExtension, capturePage, requestPageAccess } from "./capture.js";
import * as V from "./ui/views.js";

const root = document.getElementById("app");
let state = await load();
const ui = {
  tab: "analizar",
  surface: document.body.dataset.surface || "web",
  isExtension,
  searching: false,
  progress: 0,
  pageSize: 30,
  expanded: "",
  tipIndex: Math.floor(Math.random() * 6),
  toast: null,
  confetti: false,
  aiBusy: false,
  extrasBusy: "",
  chromeAi: "",
  lastSearchSummary: ""
};
let searchController = null;
let lastGoalsMet = goalsMet();

// ------------------------------------------------------------------ render
function visibleResults() {
  const f = state.filters;
  const filters = { ...f, types: f.group !== "all" ? TYPE_GROUPS[f.group]?.types : [] };
  return sortResults(applyFilters(state.results, filters), state.sort);
}

function render() {
  const active = document.activeElement;
  const focusId = active?.id;
  const selection = focusId && "selectionStart" in active ? [active.selectionStart, active.selectionEnd] : null;
  const scrollY = root.scrollTop;

  let body = "";
  if (ui.tab === "analizar") body = V.analyzeView(state, ui);
  else if (ui.tab === "resultados") body = V.resultsView(state, ui, visibleResults());
  else if (ui.tab === "profe") body = V.profeView(state, ui, insights());
  else if (ui.tab === "imagenes") body = V.imagesView(state, ui);
  else if (ui.tab === "proyectos") body = V.projectsView(state, ui);
  else if (ui.tab === "antecedentes") body = V.savedView(state, ui);
  else if (ui.tab === "fuentes") body = V.sourcesView(state, ui);
  else body = V.settingsView(state, ui);

  document.documentElement.dataset.theme = state.settings.theme === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : state.settings.theme;
  ui.enter = ui.renderedTab !== ui.tab;
  ui.renderedTab = ui.tab;
  root.innerHTML = V.shell(state, ui, body);
  root.scrollTop = scrollY;

  if (focusId) {
    const node = document.getElementById(focusId);
    if (node) {
      node.focus({ preventScroll: true });
      if (selection && "setSelectionRange" in node) try { node.setSelectionRange(...selection); } catch { /* inputs numéricos */ }
    }
  }
}

function commit(redraw = true) {
  save(state);
  if (redraw) render();
}

let toastTimer = null;
function toast(text, kind = "") {
  ui.toast = { text, kind };
  render();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast = null; render(); }, 2600);
}

function insights() {
  return tutorInsights({ results: sortResults(state.results, "relevance"), query: state.query, saved: state.saved, goals: state.settings.goals });
}

function goalsMet() {
  const g = state.settings.goals;
  return state.saved.filter(d => d.scope === "pe").length >= g.national && state.saved.filter(d => d.scope !== "pe").length >= g.international;
}

async function copy(text, message = "Copiado al portapapeles ✓") {
  try {
    await navigator.clipboard.writeText(text);
    toast(message, "ok");
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(area); area.select(); document.execCommand("copy"); area.remove();
    toast(message, "ok");
  }
}

function download(name, content, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const findDoc = id => state.results.find(d => d.id === id) || state.saved.find(d => d.id === id);

// ------------------------------------------------------------------ flujo principal
function analyze({ autoSearch = true } = {}) {
  const text = state.input.text.trim();
  if (!text) return;
  const analysis = extractKeywords(text);
  state.analysis = analysis;
  // Consulta inicial de ~4-5 palabras: frases principales primero, luego términos no cubiertos.
  let top = [text];
  if (analysis.wordCount > 6) {
    top = [];
    let words = 0;
    for (const term of [...analysis.phrases.slice(0, 2).map(p => p.term), ...analysis.keywords.map(k => k.term)]) {
      if (words >= 4) break;
      if (top.some(prev => prev.includes(term))) continue;
      top.push(term);
      words += term.split(" ").length;
    }
  }
  state.selectedTerms = analysis.doi ? [analysis.doi] : top;
  state.query = analysis.doi || buildQuery(top);
  commit();
  if (autoSearch && state.query) search();
}

async function search(queryOverride) {
  if (queryOverride !== undefined) state.query = queryOverride;
  const query = state.query.trim();
  if (!query) { toast("Escribe o elige al menos una palabra clave.", "warn"); return; }
  searchController?.abort();
  searchController = new AbortController();
  const controller = searchController;
  const sources = SOURCES.filter(s => state.settings.sources.includes(s.id));
  if (!sources.length) { toast("Activa al menos un repositorio en Fuentes.", "warn"); return; }

  ui.searching = true; ui.progress = 4; ui.tab = "resultados"; ui.expanded = ""; ui.pageSize = 30;
  state.results = []; state.discarded = 0; state.tutor.answer = null; state.tutor.chat = []; state.tutor.explain = {};
  state.sourceStatus = Object.fromEntries(sources.map(s => [s.id, { status: "waiting" }]));
  state.filters = { ...emptyState().filters };
  render();

  let finished = 0;
  const ctx = { keys: { openalex: state.settings.openalexKey } };
  const phrases = state.selectedTerms.filter(t => t.includes(" "));
  const { results, discarded } = await runSearch({
    query, phrases, sources, ctx, preferPeru: state.settings.preferPeru, signal: controller.signal,
    onSource: (id, status) => {
      if (controller.signal.aborted) return;
      state.sourceStatus[id] = status;
      if (status.status !== "loading") { finished++; ui.progress = Math.round((finished / sources.length) * 100); }
    },
    onUpdate: (partial, dropped) => {
      if (controller.signal.aborted) return;
      state.results = partial; state.discarded = dropped;
      render();
    }
  });
  if (controller.signal.aborted) return;
  state.results = results; state.discarded = discarded;
  state.lastSearchAt = new Date().toISOString();
  state.history = [{ query, count: results.length, at: state.lastSearchAt }, ...state.history.filter(h => h.query !== query)].slice(0, 15);
  ui.searching = false; ui.progress = 100;
  const pe = results.filter(d => d.scope === "pe").length;
  const failed = Object.values(state.sourceStatus).filter(s => s.status === "error").length;
  ui.lastSearchSummary = `Última búsqueda: ${results.length} documentos (${pe} nacionales).`;
  commit();
  toast(results.length ? `¡Listo! ${results.length} documentos · ${pe} 🦙 nacionales${failed ? ` · ${failed} fuente(s) sin respuesta` : ""}` : "No encontré documentos. Prueba con menos palabras o en inglés.", results.length ? "ok" : "warn");
}

async function loadExtras(kind, query) {
  const q = (query || "").trim();
  if (!q) { toast("Escribe qué quieres buscar.", "warn"); return; }
  ui.extrasBusy = kind;
  state.extras.query = q;
  state.extras.errors = { ...state.extras.errors, [kind]: "", datasets: kind === "projects" ? "" : state.extras.errors.datasets };
  render();
  if (kind === "images") {
    try { state.extras.images = await searchImages(q); } catch (e) { state.extras.images = []; state.extras.errors.images = e.message; }
  } else {
    const [projects, datasets] = await Promise.allSettled([searchProjects(q), searchDatasets(q)]);
    state.extras.projects = projects.status === "fulfilled" ? projects.value : [];
    state.extras.datasets = datasets.status === "fulfilled" ? datasets.value : [];
    if (projects.status === "rejected") state.extras.errors.projects = projects.reason.message;
    if (datasets.status === "rejected") state.extras.errors.datasets = datasets.reason.message;
  }
  ui.extrasBusy = "";
  commit();
}

async function capture({ selectionOnly = false, tabId } = {}) {
  try {
    const result = await capturePage({ selectionOnly, tabId });
    setInput(result.text, result.origin, result.url);
    toast(`Texto capturado: ${result.text.trim().split(/\s+/).length} palabras`, "ok");
    analyze({ autoSearch: state.settings.autoSearch });
  } catch (error) {
    if (error.message === "PDF_VIEWER") toast("En PDFs: selecciona el texto, clic derecho → «🦉 Buscar antecedentes».", "warn");
    else toast(error.message, "warn");
  }
}

function setInput(text, origin = "", url = "") {
  state.input = { text: String(text).slice(0, 40000), origin, url };
  ui.tab = "analizar";
}

// ------------------------------------------------------------------ IA
const aiContextDocs = () => sortResults(state.results, "relevance").slice(0, 12);

async function aiRun(prompt, assign) {
  ui.aiBusy = true; render();
  try {
    const text = await askAI({ ...state.settings }, prompt);
    assign({ text: text || "(sin respuesta)" });
  } catch (error) {
    assign({ error: error.message });
  } finally {
    ui.aiBusy = false; commit();
  }
}

async function explainDoc(id) {
  const doc = findDoc(id);
  if (!doc) return;
  if (state.settings.provider === "none") {
    ui.expanded = id; render();
    toast("Te muestro la ficha. Activa una IA gratis en Ajustes para explicaciones redactadas.", "");
    return;
  }
  state.tutor.explain[id] = { loading: true }; render();
  try {
    const text = await askAI(state.settings, PROMPTS.explain(doc));
    state.tutor.explain[id] = { text };
  } catch (error) {
    state.tutor.explain[id] = { error: error.message };
  }
  commit();
}

// ------------------------------------------------------------------ acciones
const actions = {
  tab: el => { ui.tab = el.dataset.tab; ui.expanded = ""; render(); root.scrollTop = 0; if (ui.tab === "ajustes") refreshChromeAi(); },
  "next-tip": () => { ui.tipIndex++; render(); },
  "toggle-theme": () => { state.settings.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; commit(); },
  "open-panel": async () => { try { const w = await chrome.windows.getCurrent(); await chrome.sidePanel.open({ windowId: w.id }); window.close(); } catch { toast("No se pudo abrir el panel lateral.", "warn"); } },
  "capture-page": async () => { if (!(await requestPageAccess())) { toast("Necesito permiso para leer la página.", "warn"); return; } capture(); },
  "capture-selection": async () => { if (!(await requestPageAccess())) { toast("Necesito permiso para leer la página.", "warn"); return; } capture({ selectionOnly: true }); },
  "clear-input": () => { state.input = { text: "", origin: "", url: "" }; state.analysis = null; state.selectedTerms = []; commit(); },
  analyze: () => analyze(),
  "toggle-term": el => {
    const term = el.dataset.term;
    state.selectedTerms = state.selectedTerms.includes(term) ? state.selectedTerms.filter(t => t !== term) : [...state.selectedTerms, term];
    state.query = buildQuery(state.selectedTerms, { maxTerms: 8 });
    commit();
  },
  search: () => search(),
  "run-query": el => { state.selectedTerms = [el.dataset.q]; search(el.dataset.q); },
  "clear-history": () => { state.history = []; commit(); },
  filter: el => { state.filters[el.dataset.key] = el.dataset.value; ui.pageSize = 30; commit(); },
  "reset-filters": () => { state.filters = { ...emptyState().filters }; commit(); },
  "add-filter-word": el => { state.filters.text = `"${el.dataset.q}"`; commit(); },
  "year-filter": el => { state.filters.from = el.dataset.y; state.filters.to = el.dataset.y; ui.tab = "resultados"; commit(); },
  more: () => { ui.pageSize += 30; render(); },
  expand: el => { ui.expanded = ui.expanded === el.dataset.id ? "" : el.dataset.id; render(); },
  "goto-doc": el => gotoDoc(el.dataset.id),
  "goto-ref": el => { const doc = aiContextDocs()[Number(el.dataset.n) - 1]; if (doc) gotoDoc(doc.id); },
  save: el => {
    const doc = findDoc(el.dataset.id);
    if (!doc) return;
    const exists = state.saved.some(s => s.id === doc.id);
    state.saved = exists ? state.saved.filter(s => s.id !== doc.id) : [...state.saved, doc];
    commit();
    if (!exists) {
      const met = goalsMet();
      if (met && !lastGoalsMet) { ui.confetti = true; render(); setTimeout(() => { ui.confetti = false; render(); }, 2600); toast("🎓 ¡Meta de antecedentes cumplida! Excelente trabajo.", "ok"); }
      else toast(doc.scope === "pe" ? "⭐ Guardado como antecedente nacional" : "⭐ Guardado como antecedente internacional", "ok");
      lastGoalsMet = met;
    } else lastGoalsMet = goalsMet();
  },
  "copy-apa": el => { const doc = findDoc(el.dataset.id); if (doc) copy(apa(doc), "Cita APA copiada ✓"); },
  "copy-paragraph": el => { const doc = findDoc(el.dataset.id); if (doc) copy(antecedentParagraph(doc), "Antecedente redactado copiado ✓"); },
  "copy-text": el => copy(el.dataset.text),
  "copy-all-apa": () => copy([...state.saved].map(apa).sort((a, b) => a.localeCompare(b, "es")).join("\n\n"), "Lista de referencias APA copiada ✓"),
  "copy-all-paragraphs": () => {
    const pe = state.saved.filter(d => d.scope === "pe").map(antecedentParagraph);
    const intl = state.saved.filter(d => d.scope !== "pe").map(antecedentParagraph);
    copy(`Antecedentes internacionales\n\n${intl.join("\n\n")}\n\nAntecedentes nacionales\n\n${pe.join("\n\n")}`, "Antecedentes redactados copiados ✓");
  },
  export: el => {
    const f = el.dataset.format;
    if (f === "bib") download("antecedentes.bib", state.saved.map(bibtex).join("\n\n"), "application/x-bibtex");
    if (f === "ris") download("antecedentes.ris", state.saved.map(ris).join("\n"), "application/x-research-info-systems");
    if (f === "csv") download("antecedentes.csv", `﻿${csv(state.saved)}`, "text/csv;charset=utf-8");
  },
  explain: el => explainDoc(el.dataset.id),
  "ai-suggest": () => aiRun(PROMPTS.suggest(state.input.text.slice(0, 1500) || state.query, buildContext(aiContextDocs())), r => { state.tutor.answer = r; }),
  "test-ai": async () => {
    ui.aiBusy = true; render();
    try { const t = await askAI(state.settings, "Responde solo: «Hola, soy el Profe y estoy listo.»"); toast(`✅ ${t.slice(0, 80)}`, "ok"); }
    catch (e) { toast(`⚠️ ${e.message}`, "warn"); }
    finally { ui.aiBusy = false; render(); }
  },
  backup: () => download("academic-finder-respaldo.json", JSON.stringify(state, null, 2), "application/json"),
  "reset-all": () => { if (confirm("¿Borrar búsquedas, antecedentes guardados y ajustes de este navegador?")) { state = emptyState(); commit(); toast("Datos borrados.", ""); } }
};

function gotoDoc(id) {
  ui.tab = "resultados"; ui.expanded = id;
  state.filters = { ...emptyState().filters };
  const index = visibleResults().findIndex(d => d.id === id);
  if (index >= ui.pageSize) ui.pageSize = index + 1;
  render();
  document.getElementById(`doc-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function refreshChromeAi() {
  const status = await chromeAiStatus();
  ui.chromeAi = { available: "lista ✅", downloadable: "disponible (se descargará al usarla)", downloading: "descargando…", unavailable: "no disponible en este equipo" }[status] || status;
  if (ui.tab === "ajustes") render();
}

// ------------------------------------------------------------------ eventos (delegación)
root.addEventListener("click", event => {
  const el = event.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) { event.preventDefault(); fn(el); }
});

let filterTimer = null;
root.addEventListener("input", event => {
  const el = event.target;
  const key = el.dataset.input;
  if (key === "input-text") {
    state.input.text = el.value;
    save(state);
    const words = el.value.trim() ? el.value.trim().split(/\s+/).length : 0;
    root.querySelectorAll("[data-act='analyze'], [data-act='clear-input']").forEach(button => { button.disabled = !words; });
    const counter = document.getElementById("word-count");
    if (counter) counter.textContent = `${words} ${words === 1 ? "palabra" : "palabras"}`;
  }
  if (key === "query") { state.query = el.value; save(state); }
  if (key === "filter-text") {
    state.filters.text = el.value;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => { ui.pageSize = 30; commit(); }, 220);
  }
});

root.addEventListener("keydown", event => {
  if (event.key === "Enter" && event.target.id === "query-input") { event.preventDefault(); search(); }
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && event.target.id === "input-text") { event.preventDefault(); analyze(); }
});

root.addEventListener("change", event => {
  const el = event.target;
  const kind = el.dataset.change;
  const s = state.settings;
  if (kind === "filter") { state.filters[el.dataset.key] = el.value; ui.pageSize = 30; }
  else if (kind === "filter-check") state.filters[el.dataset.key] = el.checked;
  else if (kind === "years") { state.filters.from = el.value; state.filters.to = ""; }
  else if (kind === "sort") state.sort = el.value;
  else if (kind === "source-toggle") s.sources = el.checked ? [...new Set([...s.sources, el.dataset.id])] : s.sources.filter(id => id !== el.dataset.id);
  else if (kind === "provider") { s.provider = el.value; if (el.value === "chrome") refreshChromeAi(); }
  else if (kind === "model") s.models = { ...s.models, [s.provider]: el.value.trim() };
  else if (kind === "key") s.keys = { ...s.keys, [s.provider]: el.value.trim() };
  else if (kind === "ollama-url") s.ollamaUrl = el.value.trim();
  else if (kind === "openalex-key") s.openalexKey = el.value.trim();
  else if (kind === "goal") s.goals = { ...s.goals, [el.dataset.key]: Math.max(1, Number(el.value) || 1) };
  else if (kind === "pref") s[el.dataset.key] = el.checked;
  else return;
  commit();
});

root.addEventListener("submit", event => {
  event.preventDefault();
  const form = event.target;
  if (form.dataset.form === "add-term") {
    const input = form.querySelector("input");
    const term = input.value.trim();
    if (!term) return;
    state.analysis = state.analysis || { keywords: [], phrases: [], language: "es", doi: "", wordCount: 0 };
    const bucket = term.includes(" ") ? state.analysis.phrases : state.analysis.keywords;
    if (!bucket.some(k => k.term === term)) bucket.unshift({ term, score: 99 });
    state.selectedTerms = [...new Set([...state.selectedTerms, term])];
    state.query = buildQuery(state.selectedTerms, { maxTerms: 8 });
    input.value = "";
    commit();
  }
  if (form.dataset.form === "extras") {
    const value = form.querySelector("input").value;
    if (form.dataset.kind === "images") ui.imagesQuery = value; else ui.projectsQuery = value;
    loadExtras(form.dataset.kind, value);
  }
  if (form.dataset.form === "chat") {
    const input = form.querySelector("input");
    const question = input.value.trim();
    if (!question || ui.aiBusy) return;
    state.tutor.chat.push({ role: "user", text: question });
    input.value = "";
    aiRun(PROMPTS.chat(question, state.query, buildContext(aiContextDocs())), r => { state.tutor.chat.push({ role: "ai", ...r }); });
  }
});

matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (state.settings.theme === "auto") render(); });

// Texto que llega desde el menú contextual (selección en una página o PDF).
onIncoming(async incoming => {
  if (incoming.capturePage) { await capture({ tabId: incoming.tabId }); return; }
  setInput(incoming.text, incoming.origin, incoming.url);
  toast("📥 Texto recibido desde la página", "ok");
  analyze({ autoSearch: state.settings.autoSearch });
});

// La versión web acepta ?q=… para compartir búsquedas.
const sharedQuery = new URLSearchParams(location.search).get("q");
if (sharedQuery) { setInput(sharedQuery, "Enlace compartido"); analyze(); }

render();

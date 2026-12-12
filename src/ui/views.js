// Vistas de la interfaz. Cada función devuelve HTML; los eventos se delegan en app.js (data-act).
import { esc, highlight, excerpt, plural, timeAgo } from "./helpers.js";
import { SCOPES, TYPE_LABELS, TYPE_GROUPS, TRUST_LABELS } from "../core/trust.js";
import { SOURCES, DIRECTORY } from "../connectors/registry.js";
import { apa, ficha, antecedentParagraph } from "../core/cite.js";
import { queryTerms } from "../core/keywords.js";
import { PROVIDERS, miniMarkdown } from "../tutor/ai.js";
import { translateTerms } from "../tutor/offline.js";

export const TABS = [
  ["analizar", "✍️", "Texto"],
  ["resultados", "📚", "Resultados"],
  ["profe", "🦉", "Profe"],
  ["imagenes", "🖼️", "Imágenes"],
  ["proyectos", "🧪", "Proyectos"],
  ["antecedentes", "⭐", "Mis antecedentes"],
  ["fuentes", "🧭", "Fuentes"],
  ["ajustes", "⚙️", "Ajustes"]
];

const PROFE_TIPS = [
  "Pega un párrafo de tu tesis o de un PDF y te muestro antecedentes reales, con su fuente.",
  "Los antecedentes nacionales salen de repositorios peruanos como ALICIA (CONCYTEC).",
  "Selecciona texto en cualquier página o PDF, clic derecho → «Buscar antecedentes».",
  "Filtra dentro de los resultados con una palabra o con \"una frase exacta\" entre comillas.",
  "No muestro prensa ni blogs: solo revistas, tesis, repositorios e instituciones.",
  "Marca ⭐ los documentos que te sirvan y te armo la lista APA automáticamente."
];

export function shell(state, ui, body) {
  const busy = ui.searching ? `<div class="topline"><i style="width:${ui.progress}%"></i></div>` : "";
  const savedCount = state.saved.length;
  return `
  ${busy}
  <header class="app-header">
    <button class="brand" data-act="tab" data-tab="analizar" title="Inicio">
      <span class="owl ${ui.searching ? "thinking" : ""}">🦉</span>
      <span class="brand-text"><b>Academic Finder</b><small>Tu profe de antecedentes</small></span>
    </button>
    <div class="header-actions">
      ${ui.surface === "popup" ? `<button class="icon-btn" data-act="open-panel" title="Abrir en panel lateral">⇱</button>` : ""}
      <button class="icon-btn" data-act="toggle-theme" title="Cambiar tema">${state.settings.theme === "dark" ? "☀️" : "🌙"}</button>
    </div>
  </header>
  ${ui.surface === "web" ? `<div class="web-banner">🧩 Versión web de prueba. Para leer páginas, PDF y Google Docs <a href="dist/academic-finder-ia-extension.zip" download>descarga la extensión para Chrome</a> · <a href="https://github.com/oprbguitar/academico#instalación" target="_blank" rel="noopener">cómo instalar</a></div>` : ""}
  <nav class="tabs" role="tablist">
    ${TABS.map(([id, icon, label]) => {
      const count = id === "resultados" ? state.results.length : id === "antecedentes" ? savedCount : 0;
      return `<button role="tab" class="tab ${ui.tab === id ? "active" : ""}" data-act="tab" data-tab="${id}" aria-selected="${ui.tab === id}"><span>${icon}</span>${label}${count ? `<em>${count}</em>` : ""}</button>`;
    }).join("")}
  </nav>
  <main class="view view-${ui.tab} ${ui.enter ? "enter" : ""}">${body}</main>
  ${ui.toast ? `<div class="toast ${ui.toast.kind || ""}">${esc(ui.toast.text)}</div>` : ""}
  ${ui.confetti ? `<div class="confetti" aria-hidden="true">${"🎉✨⭐🎓📚".repeat(4).split("").map((c, i) => `<span style="--i:${i}">${c}</span>`).join("")}</div>` : ""}`;
}

// ---------------------------------------------------------------- Texto / análisis
export function analyzeView(state, ui) {
  const tip = PROFE_TIPS[ui.tipIndex % PROFE_TIPS.length];
  const a = state.analysis;
  const words = state.input.text.trim() ? state.input.text.trim().split(/\s+/).length : 0;
  return `
  <section class="profe-bubble">
    <span class="owl big">🦉</span>
    <p><b>¡Hola! Soy el Profe.</b> ${esc(tip)} <button class="link" data-act="next-tip">Otro consejo →</button></p>
  </section>

  <section class="card">
    <div class="card-head"><h2><span class="step">1</span> Tu texto o tema</h2>${state.input.origin ? `<span class="origin" title="${esc(state.input.url)}">📎 ${esc(state.input.origin).slice(0, 60)}</span>` : ""}</div>
    <textarea id="input-text" data-input="input-text" rows="6" placeholder="Pega aquí un párrafo, el título o resumen de tu tesis, o escribe una frase como: anemia en gestantes de zonas rurales">${esc(state.input.text)}</textarea>
    <div class="row wrap gap">
      ${ui.isExtension ? `<button class="btn soft" data-act="capture-page" title="Lee el texto de la pestaña actual (web o Google Docs)">📄 Leer página actual</button>
      <button class="btn soft" data-act="capture-selection" title="Usa el texto que seleccionaste en la página">✂️ Usar selección</button>` : ""}
      <button class="btn ghost" data-act="clear-input" ${words ? "" : "disabled"}>🧹 Limpiar</button>
      <span id="word-count" class="muted small push">${plural(words, "palabra", "palabras")}</span>
    </div>
    <button class="btn primary block" data-act="analyze" ${words ? "" : "disabled"}>✨ Analizar y buscar antecedentes</button>
    ${ui.isExtension ? `<p class="hint">¿Estás en un PDF? Selecciona el texto, clic derecho → <b>🦉 Buscar antecedentes</b>.</p>` : `<p class="hint">En la versión extensión también puedes leer la página o PDF que estás viendo.</p>`}
  </section>

  ${a ? keywordsCard(state, ui) : ""}

  ${state.history.length ? `<section class="card subtle">
    <div class="card-head"><h3>🕘 Búsquedas recientes</h3><button class="link" data-act="clear-history">Borrar</button></div>
    <div class="chips">${state.history.slice(0, 8).map(h => `<button class="chip" data-act="run-query" data-q="${esc(h.query)}">${esc(h.query)} <em>${h.count}</em></button>`).join("")}</div>
  </section>` : ""}`;
}

function keywordsCard(state, ui) {
  const a = state.analysis;
  const selected = new Set(state.selectedTerms);
  const chip = item => `<button class="chip toggle ${selected.has(item.term) ? "on" : ""}" data-act="toggle-term" data-term="${esc(item.term)}">${selected.has(item.term) ? "✓ " : "+ "}${esc(item.term)}</button>`;
  const english = translateTerms(state.selectedTerms).join(" ");
  return `<section class="card">
    <div class="card-head"><h2><span class="step">2</span> Palabras clave detectadas</h2><span class="pill">${a.language === "en" ? "EN · Inglés" : "ES · Español"}</span></div>
    ${a.doi ? `<p class="note">🔗 Detecté un DOI: <b>${esc(a.doi)}</b>. <button class="link" data-act="run-query" data-q="${esc(a.doi)}">Buscar ese documento</button></p>` : ""}
    ${a.phrases.length ? `<h4 class="mini-title">Frases</h4><div class="chips">${a.phrases.map(chip).join("")}</div>` : ""}
    <h4 class="mini-title">Términos</h4>
    <div class="chips">${a.keywords.map(chip).join("") || `<span class="muted">No se detectaron términos.</span>`}</div>
    <form class="row gap add-term" data-form="add-term">
      <input id="custom-term" placeholder="Agregar palabra o frase…" autocomplete="off">
      <button class="btn soft" type="submit">Agregar</button>
    </form>
    <label class="field">Se buscará:
      <input id="query-input" data-input="query" value="${esc(state.query)}" placeholder="Elige términos arriba o escribe tu consulta">
    </label>
    <div class="row gap wrap">
      <button class="btn primary grow" data-act="search">🔎 Buscar en ${plural(state.settings.sources.length, "repositorio", "repositorios")}</button>
      ${english && english !== state.query ? `<button class="btn soft" data-act="run-query" data-q="${esc(english)}" title="Buscar los mismos términos en inglés">EN · En inglés</button>` : ""}
    </div>
    ${ui.lastSearchSummary ? `<p class="hint">${esc(ui.lastSearchSummary)}</p>` : ""}
  </section>`;
}

// ---------------------------------------------------------------- Resultados
export function radar(state, ui) {
  const enabled = SOURCES.filter(s => state.settings.sources.includes(s.id));
  return `<div class="radar">${enabled.map(source => {
    const st = state.sourceStatus[source.id] || {};
    const icon = st.status === "loading" ? `<i class="spin"></i>` : st.status === "done" ? `<b>${st.count}</b>` : st.status === "error" ? "⚠️" : "·";
    return `<span class="radar-chip ${st.status || "idle"} r-${source.region}" title="${esc(source.label)}: ${esc(st.status === "error" ? st.message : source.description)}">${SCOPES[source.region].flag} ${esc(source.label)} ${icon}</span>`;
  }).join("")}</div>`;
}

export function resultsView(state, ui, visible) {
  if (!state.results.length && !ui.searching) {
    return `<div class="empty"><span class="owl big">🦉</span><h2>Aún no hay resultados</h2><p>Ve a <b>Texto</b>, pega tu párrafo o tema y presiona «Analizar y buscar».</p><button class="btn primary" data-act="tab" data-tab="analizar">✍️ Ir a Texto</button></div>`;
  }
  const f = state.filters;
  const counts = { all: state.results.length, pe: 0, latam: 0, intl: 0 };
  state.results.forEach(d => counts[d.scope]++);
  const terms = [...queryTerms(state.query), ...queryTerms(f.text)];
  const shown = visible.slice(0, ui.pageSize);
  const year = new Date().getFullYear();
  const sourcesInResults = [...new Set(state.results.flatMap(d => d.provenance.map(p => p.source)))];
  return `
  <section class="results-top">
    <div class="row between"><h2 class="title-sm">«${esc(state.query)}»</h2><button class="btn ghost small" data-act="search" title="Volver a consultar">↻</button></div>
    ${radar(state, ui)}
  </section>

  <section class="filters">
    <input id="filter-text" class="filter-search" data-input="filter-text" value="${esc(f.text)}" placeholder='🔍 Filtrar por palabra o "frase exacta"…'>
    <div class="segmented">
      ${["all", "pe", "latam", "intl"].map(scope => `<button class="${f.scope === scope ? "on" : ""}" data-act="filter" data-key="scope" data-value="${scope}">${scope === "all" ? "Todos" : `${SCOPES[scope].flag} ${SCOPES[scope].label}`} <em>${counts[scope]}</em></button>`).join("")}
    </div>
    <div class="filter-grid">
      <select data-change="filter" data-key="group" aria-label="Tipo de documento">
        <option value="all">📄 Todo tipo</option>
        ${Object.entries(TYPE_GROUPS).map(([key, g]) => `<option value="${key}" ${f.group === key ? "selected" : ""}>${g.label}</option>`).join("")}
      </select>
      <select data-change="filter" data-key="trust" aria-label="Confianza">
        <option value="all">🛡️ Toda confianza</option>
        ${Object.entries(TRUST_LABELS).map(([key, t]) => `<option value="${key}" ${f.trust === key ? "selected" : ""}>${t.icon} ${t.label}</option>`).join("")}
      </select>
      <select data-change="years" aria-label="Años">
        <option value="">📅 Todos los años</option>
        ${[[5, "Últimos 5 años"], [10, "Últimos 10 años"], [3, "Últimos 3 años"]].map(([n, label]) => `<option value="${year - n + 1}" ${String(f.from) === String(year - n + 1) && !f.to ? "selected" : ""}>${label}</option>`).join("")}
      </select>
      <select data-change="filter" data-key="source" aria-label="Fuente">
        <option value="all">🗂️ Todas las fuentes</option>
        ${sourcesInResults.map(s => `<option ${f.source === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
      </select>
      <select data-change="sort" aria-label="Ordenar">
        ${[["relevance", "⭐ Más relevantes"], ["recent", "🆕 Más recientes"], ["cited", "📈 Más citados"], ["trust", "🛡️ Más confiables"]].map(([v, l]) => `<option value="${v}" ${state.sort === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
      <label class="check"><input type="checkbox" data-change="filter-check" data-key="openAccess" ${f.openAccess ? "checked" : ""}> 🔓 Acceso abierto</label>
    </div>
  </section>

  <p class="summary">Mostrando <b>${visible.length}</b> de ${state.results.length} documentos${state.discarded ? ` · ${state.discarded} descartados por ser prensa o blogs` : ""}${hasFilters(f) ? ` · <button class="link" data-act="reset-filters">Quitar filtros</button>` : ""}</p>

  <div class="results">${shown.map((doc, i) => resultCard(doc, i + 1, state, ui, terms)).join("") || `<div class="empty small"><p>Ningún documento coincide con los filtros. Prueba quitando alguno.</p></div>`}</div>
  ${visible.length > shown.length ? `<button class="btn soft block" data-act="more">Ver ${Math.min(30, visible.length - shown.length)} más</button>` : ""}`;
}

const hasFilters = f => f.text || f.scope !== "all" || f.trust !== "all" || f.group !== "all" || f.openAccess || f.from || f.to || f.source !== "all";

function resultCard(doc, n, state, ui, terms) {
  const saved = state.saved.some(s => s.id === doc.id);
  const open = ui.expanded === doc.id;
  const scope = SCOPES[doc.scope];
  const trust = TRUST_LABELS[doc.trust];
  const where = doc.venue || doc.institutions[0] || doc.publisher || "";
  const explain = state.tutor.explain[doc.id];
  return `<article class="doc ${open ? "open" : ""} t-${doc.trust}" id="doc-${esc(doc.id)}">
    <div class="doc-badges">
      <span class="badge scope-${doc.scope}" title="${esc(doc.scopeReason)}">${scope.flag} ${scope.hint}</span>
      <span class="badge type">${esc(TYPE_LABELS[doc.type] || "Documento")}</span>
      <span class="badge trust-${doc.trust}" title="${esc(doc.trustReasons.join(" "))}">${trust.icon} ${trust.label}</span>
      ${doc.openAccess ? `<span class="badge oa">🔓 Abierto</span>` : ""}
      <span class="doc-num">#${n}</span>
    </div>
    <h3><a href="${esc(doc.url || "#")}" target="_blank" rel="noopener">${highlight(doc.title, terms)}</a></h3>
    <p class="doc-meta">${esc(doc.authors.slice(0, 3).join("; ") || "Autor no indicado")}${doc.authors.length > 3 ? " et al." : ""} · <b>${doc.year || "s. f."}</b>${where ? ` · <i>${esc(where)}</i>` : ""}</p>
    ${doc.abstract ? `<p class="doc-abstract">${highlight(open ? doc.abstract : excerpt(doc.abstract, terms), terms)}</p>` : `<p class="doc-abstract muted">La fuente no entregó resumen.</p>`}
    ${doc.keywords.length ? `<div class="kw">${doc.keywords.slice(0, open ? 14 : 5).map(k => `<button class="kw-chip" data-act="add-filter-word" data-q="${esc(k)}" title="Filtrar por este concepto">${highlight(k, terms)}</button>`).join("")}</div>` : ""}
    <div class="doc-foot">
      <span class="meter" title="Relevancia ${doc.relevance}/100"><i style="width:${doc.relevance}%"></i></span>
      <span class="muted small">${doc.relevance}% · ${doc.citations ? `${doc.citations} citas · ` : ""}${esc([...new Set(doc.provenance.map(p => p.source))].join(", "))}</span>
    </div>
    <div class="doc-actions">
      <button class="btn small ${saved ? "saved" : "soft"}" data-act="save" data-id="${esc(doc.id)}">${saved ? "⭐ Guardado" : "☆ Antecedente"}</button>
      <button class="btn small ghost" data-act="copy-apa" data-id="${esc(doc.id)}">❝ APA</button>
      <button class="btn small ghost" data-act="expand" data-id="${esc(doc.id)}">${open ? "▴ Cerrar" : "📋 Ficha"}</button>
      <button class="btn small ghost" data-act="explain" data-id="${esc(doc.id)}">🦉 Explícame</button>
      ${doc.pdfUrl ? `<a class="btn small ghost" href="${esc(doc.pdfUrl)}" target="_blank" rel="noopener">PDF ↗</a>` : ""}
    </div>
    ${open ? docDetail(doc) : ""}
    ${explain ? `<div class="ai-box">${explain.loading ? `<p class="muted"><i class="spin"></i> El Profe está leyendo el documento…</p>` : explain.error ? `<p class="error">⚠️ ${esc(explain.error)}</p>` : miniMarkdown(explain.text, esc)}</div>` : ""}
  </article>`;
}

function docDetail(doc) {
  const f = ficha(doc);
  return `<div class="detail">
    <div class="detail-grid">
      <div><h4>📌 Ficha de antecedente</h4>
        <dl class="ficha">
          <dt>Objetivo</dt><dd>${esc(f.objetivo || "No indicado en el resumen")}</dd>
          <dt>Metodología</dt><dd>${esc(f.metodo || "No indicada en el resumen")}</dd>
          <dt>Resultados</dt><dd>${esc(f.resultados || "No indicados en el resumen")}</dd>
          <dt>Conclusión</dt><dd>${esc(f.conclusion || "No indicada en el resumen")}</dd>
        </dl>
        <button class="btn small soft" data-act="copy-paragraph" data-id="${esc(doc.id)}">📝 Copiar como antecedente redactado</button>
      </div>
      <div><h4>🛡️ ¿Por qué es confiable?</h4><ul class="reasons">${doc.trustReasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
        <h4>📍 Ámbito</h4><p class="small">${esc(doc.scopeReason)}</p>
        <h4>📊 Puntaje de relevancia</h4>
        <ul class="score">${Object.entries(doc.scoreParts || {}).map(([k, v]) => `<li><span>${esc(k)}</span><b>${v}</b></li>`).join("")}</ul>
      </div>
    </div>
    <p class="cite"><b>APA 7:</b> ${esc(apa(doc))}</p>
    ${doc.doi ? `<p class="small">DOI: <a href="https://doi.org/${esc(doc.doi)}" target="_blank" rel="noopener">${esc(doc.doi)}</a></p>` : ""}
  </div>`;
}

// ---------------------------------------------------------------- Profe
export function profeView(state, ui, insights) {
  const provider = PROVIDERS[state.settings.provider];
  if (!insights) {
    return `<div class="empty"><span class="owl big">🦉</span><h2>Necesito material para opinar</h2><p>Haz una búsqueda y te diré qué temas, autores, métodos y vacíos veo en la literatura.</p><button class="btn primary" data-act="tab" data-tab="analizar">✍️ Empezar</button></div>`;
  }
  const { scope, total } = insights;
  const pct = n => Math.round((n / Math.max(total, 1)) * 100);
  const years = Object.keys(insights.byYear).map(Number).sort();
  const recentYears = years.slice(-12);
  const maxYear = Math.max(...recentYears.map(y => insights.byYear[y]), 1);
  const answer = state.tutor.answer;
  return `
  <section class="profe-head">
    <span class="owl big ${ui.aiBusy ? "thinking" : ""}">🦉</span>
    <div><h2>Lo que veo en «${esc(state.query)}»</h2><p class="muted">${total} documentos analizados · ${provider.label}</p></div>
  </section>

  <section class="card">
    <h3>🎯 Tu meta de antecedentes</h3>
    ${Object.entries(insights.progress).map(([key, p]) => {
      const ratio = Math.min(1, p.done / Math.max(p.goal, 1));
      return `<div class="goal"><span>${key === "nacionales" ? "🦙 Nacionales" : key === "internacionales" ? "🌐 Internacionales" : `🕒 Recientes ${p.label}`}</span><span class="goal-bar"><i style="width:${ratio * 100}%" class="${ratio >= 1 ? "done" : ""}"></i></span><b>${p.done}/${p.goal}</b></div>`;
    }).join("")}
    <p class="hint">Marca ⭐ en los resultados para sumar. La meta se ajusta en Ajustes.</p>
  </section>

  <section class="card">
    <h3>🗺️ Cobertura</h3>
    <div class="stack-bar">
      <i class="pe" style="width:${pct(scope.pe)}%" title="Perú ${scope.pe}"></i><i class="latam" style="width:${pct(scope.latam)}%" title="Latinoamérica ${scope.latam}"></i><i class="intl" style="width:${pct(scope.intl)}%" title="Internacional ${scope.intl}"></i>
    </div>
    <p class="legend"><span class="dot pe"></span>Perú ${scope.pe} <span class="dot latam"></span>Latam ${scope.latam} <span class="dot intl"></span>Internacional ${scope.intl}</p>
    ${recentYears.length ? `<div class="years">${recentYears.map(y => `<button class="year" data-act="year-filter" data-y="${y}" title="${insights.byYear[y]} documentos en ${y}"><i style="height:${(insights.byYear[y] / maxYear) * 100}%"></i><small>${String(y).slice(2)}</small></button>`).join("")}</div>` : ""}
  </section>

  <section class="card tips">
    <h3>💡 Consejos del Profe</h3>
    ${insights.tips.map(t => `<p class="tip"><span>${t.icon}</span>${esc(t.text)}</p>`).join("") || `<p class="muted">¡Vas muy bien! La búsqueda está equilibrada.</p>`}
  </section>

  ${insights.related.length ? `<section class="card">
    <h3>🧩 Temas relacionados que aparecen en la literatura</h3>
    <p class="hint">Toca un tema para buscarlo junto con tu consulta.</p>
    <div class="chips">${insights.related.map(r => `<button class="chip" data-act="run-query" data-q="${esc(`${state.query} ${r.term}`)}">${esc(r.term)} <em>${r.count}</em></button>`).join("")}</div>
  </section>` : ""}

  <section class="card">
    <h3>🔭 Próximas búsquedas sugeridas</h3>
    <div class="chips">${insights.nextSearches.map(q => `<button class="chip outline" data-act="run-query" data-q="${esc(q)}">🔎 ${esc(q)}</button>`).join("")}
    ${translateTerms(state.selectedTerms.length ? state.selectedTerms : [state.query]).length ? `<button class="chip outline" data-act="run-query" data-q="${esc(translateTerms(state.selectedTerms.length ? state.selectedTerms : [state.query]).join(" "))}">EN · ${esc(translateTerms(state.selectedTerms.length ? state.selectedTerms : [state.query]).join(" "))}</button>` : ""}</div>
  </section>

  <section class="card">
    <h3>❓ Preguntas de investigación posibles</h3>
    <ol class="questions">${insights.questions.map(q => `<li>${esc(q)} <button class="link" data-act="copy-text" data-text="${esc(q)}">Copiar</button></li>`).join("")}</ol>
  </section>

  <section class="card two-col">
    <div><h3>🏛️ Clásicos (más citados)</h3>${miniList(insights.classics, d => `${d.citations} citas`)}</div>
    <div><h3>🆕 Lo más reciente</h3>${miniList(insights.recent, d => d.year)}</div>
  </section>

  ${insights.methods.length || insights.authors.length ? `<section class="card two-col">
    ${insights.methods.length ? `<div><h3>🧪 Métodos usados</h3><ul class="bars">${insights.methods.slice(0, 6).map(m => `<li><span>${esc(m.label)}</span><b>${m.count}</b></li>`).join("")}</ul></div>` : ""}
    ${insights.authors.length ? `<div><h3>👩‍🔬 Autores que se repiten</h3><ul class="bars">${insights.authors.map(a => `<li><span>${esc(a.name)}</span><b>${a.count}</b></li>`).join("")}</ul></div>` : ""}
  </section>` : ""}

  <section class="card ai">
    <div class="card-head"><h3>🤖 Profe con IA</h3><button class="link" data-act="tab" data-tab="ajustes">${state.settings.provider === "none" ? "Activar IA gratis" : "Cambiar"}</button></div>
    ${state.settings.provider === "none"
      ? `<p class="muted">Puedes activar una IA gratuita (la integrada de Chrome, Ollama en tu PC, o Groq/Gemini/OpenRouter con clave gratis) para que el Profe redacte sugerencias usando solo las fuentes encontradas.</p>`
      : `<button class="btn primary block" data-act="ai-suggest" ${ui.aiBusy ? "disabled" : ""}>${ui.aiBusy ? "<i class='spin'></i> El Profe está pensando…" : "🦉 Pídele sugerencias al Profe"}</button>
        ${answer ? `<div class="ai-box">${answer.error ? `<p class="error">⚠️ ${esc(answer.error)}</p>` : miniMarkdown(answer.text, esc)}</div>` : ""}
        <div class="chat">${state.tutor.chat.map(m => `<div class="msg ${m.role}">${m.role === "user" ? esc(m.text) : m.error ? `<span class="error">⚠️ ${esc(m.error)}</span>` : miniMarkdown(m.text, esc)}</div>`).join("")}</div>
        <form class="row gap" data-form="chat"><input id="chat-input" placeholder="Pregúntale algo al Profe sobre tu tema…" autocomplete="off"><button class="btn soft" type="submit" ${ui.aiBusy ? "disabled" : ""}>Enviar</button></form>
        <p class="hint">El Profe IA solo puede citar los documentos encontrados ([n] = posición en la lista de resultados). Verifica siempre en la fuente original.</p>`}
  </section>`;
}

function miniList(docs, extra) {
  if (!docs.length) return `<p class="muted small">Sin datos suficientes.</p>`;
  return `<ul class="mini-list">${docs.map(d => `<li><button class="link" data-act="goto-doc" data-id="${esc(d.id)}">${esc(d.title.slice(0, 110))}</button><small>${esc((d.authors[0] || "").split(",")[0])} · ${esc(extra(d))} · ${SCOPES[d.scope].flag}</small></li>`).join("")}</ul>`;
}

// ---------------------------------------------------------------- Imágenes
export function imagesView(state, ui) {
  const ex = state.extras;
  return `<section class="card">
    <h2>🖼️ Imágenes con licencia abierta</h2>
    <p class="hint">Fotografías, diagramas e ilustraciones de Openverse (Creative Commons) y Wikimedia Commons. Siempre muestra autor y licencia para citarlas.</p>
    <form class="row gap" data-form="extras" data-kind="images"><input id="images-q" value="${esc(ui.imagesQuery ?? ex.query ?? state.query)}" placeholder="¿Qué imagen buscas? (en inglés hay más resultados)"><button class="btn primary" type="submit">Buscar</button></form>
  </section>
  ${ui.extrasBusy === "images" ? `<p class="muted center"><i class="spin"></i> Buscando imágenes…</p>` : ""}
  ${ex.errors.images ? `<p class="error">⚠️ ${esc(ex.errors.images)}</p>` : ""}
  <div class="gallery">${ex.images.map(img => `<figure class="img-card">
      <a href="${esc(img.page)}" target="_blank" rel="noopener"><img src="${esc(img.thumb)}" alt="${esc(img.title)}" loading="lazy" referrerpolicy="no-referrer"></a>
      <figcaption><b>${esc(img.title.slice(0, 70))}</b><small>${esc(img.creator.slice(0, 50))} · <a href="${esc(img.licenseUrl || img.page)}" target="_blank" rel="noopener">${esc(img.license)}</a></small><small class="muted">${esc(img.source)}</small>
      <button class="link" data-act="copy-text" data-text="${esc(`«${img.title}» por ${img.creator}, ${img.license}. ${img.source}: ${img.page}`)}">Copiar atribución</button></figcaption>
    </figure>`).join("")}</div>
  ${!ex.images.length && !ui.extrasBusy ? `<div class="empty small"><p>Escribe un concepto y busca imágenes para tus diapositivas o tu marco teórico.</p></div>` : ""}`;
}

// ---------------------------------------------------------------- Proyectos
export function projectsView(state, ui) {
  const ex = state.extras;
  return `<section class="card">
    <h2>🧪 Proyectos de investigación y datos</h2>
    <p class="hint">Proyectos financiados (OpenAIRE: Unión Europea, NSF, Wellcome, agencias nacionales y más) y conjuntos de datos con DOI (Zenodo). Útiles para justificar relevancia y encontrar datos.</p>
    <form class="row gap" data-form="extras" data-kind="projects"><input id="projects-q" value="${esc(ui.projectsQuery ?? ex.query ?? state.query)}" placeholder="Tema del proyecto (en inglés suele dar más resultados)"><button class="btn primary" type="submit">Buscar</button></form>
  </section>
  ${ui.extrasBusy === "projects" ? `<p class="muted center"><i class="spin"></i> Buscando proyectos y datos…</p>` : ""}
  ${ex.errors.projects ? `<p class="error">⚠️ Proyectos: ${esc(ex.errors.projects)}</p>` : ""}
  ${ex.projects.length ? `<h3 class="section-title">Proyectos financiados <em>${ex.projects.length}</em></h3>` : ""}
  ${ex.projects.map(p => `<article class="doc project">
    <div class="doc-badges"><span class="badge type">🏷️ Proyecto</span>${p.funder ? `<span class="badge">${esc(p.funder)}</span>` : ""}${p.code ? `<span class="badge">${esc(p.code)}</span>` : ""}</div>
    <h3><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>${p.acronym ? ` <small>(${esc(p.acronym)})</small>` : ""}</h3>
    <p class="doc-meta">${p.start ? `📅 ${esc(p.start)} → ${esc(p.end || "…")}` : ""}${p.organizations.length ? ` · 🏛️ ${esc(p.organizations.join(", "))}` : ""}</p>
    ${p.summary ? `<p class="doc-abstract">${esc(p.summary.slice(0, 400))}${p.summary.length > 400 ? "…" : ""}</p>` : ""}
    ${p.keywords.length ? `<div class="kw">${p.keywords.map(k => `<span class="kw-chip">${esc(k)}</span>`).join("")}</div>` : ""}
  </article>`).join("")}
  ${ex.errors.datasets ? `<p class="error">⚠️ Datos: ${esc(ex.errors.datasets)}</p>` : ""}
  ${ex.datasets.length ? `<h3 class="section-title">Conjuntos de datos <em>${ex.datasets.length}</em></h3>` : ""}
  ${ex.datasets.map(d => `<article class="doc project">
    <div class="doc-badges"><span class="badge type">📊 Dataset</span>${d.license ? `<span class="badge">${esc(d.license)}</span>` : ""}<span class="badge">${esc(d.source)}</span></div>
    <h3><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)}</a></h3>
    <p class="doc-meta">${esc(d.authors.join("; "))} · ${d.year || "s. f."}${d.doi ? ` · DOI ${esc(d.doi)}` : ""}</p>
    ${d.summary ? `<p class="doc-abstract">${esc(d.summary.slice(0, 300))}…</p>` : ""}
  </article>`).join("")}
  ${!ex.projects.length && !ex.datasets.length && !ui.extrasBusy ? `<div class="empty small"><p>Busca un tema para ver proyectos y datos relacionados.</p></div>` : ""}`;
}

// ---------------------------------------------------------------- Mis antecedentes
export function savedView(state, ui) {
  const goals = state.settings.goals;
  const pe = state.saved.filter(d => d.scope === "pe");
  const other = state.saved.filter(d => d.scope !== "pe");
  if (!state.saved.length) {
    return `<div class="empty"><span class="owl big">⭐</span><h2>Tu lista de antecedentes está vacía</h2><p>En Resultados, toca <b>☆ Antecedente</b> en los documentos que te sirvan. Aquí los ordeno en nacionales e internacionales con su cita APA.</p></div>`;
  }
  const group = (title, list, goal) => `<section class="card">
    <div class="card-head"><h3>${title} <em class="count">${list.length}/${goal}</em></h3></div>
    <span class="goal-bar wide"><i style="width:${Math.min(100, (list.length / goal) * 100)}%" class="${list.length >= goal ? "done" : ""}"></i></span>
    ${list.map(d => `<div class="saved-item">
      <p class="apa">${esc(apa(d))}</p>
      <div class="row gap wrap">
        <span class="badge type">${esc(TYPE_LABELS[d.type])}</span><span class="badge trust-${d.trust}">${TRUST_LABELS[d.trust].icon}</span>
        <button class="link" data-act="copy-paragraph" data-id="${esc(d.id)}">📝 Copiar redactado</button>
        <button class="link" data-act="copy-apa" data-id="${esc(d.id)}">❝ Copiar APA</button>
        <a class="link" href="${esc(d.url)}" target="_blank" rel="noopener">↗ Abrir</a>
        <button class="link danger" data-act="save" data-id="${esc(d.id)}">Quitar</button>
      </div>
    </div>`).join("") || `<p class="muted small">Aún no hay antecedentes en este grupo.</p>`}
  </section>`;
  return `
  <section class="card highlight">
    <h2>⭐ Mis antecedentes</h2>
    <p class="hint">Exporta tu lista para Word, Zotero o Mendeley.</p>
    <div class="row gap wrap">
      <button class="btn soft small" data-act="copy-all-apa">❝ Copiar referencias APA</button>
      <button class="btn soft small" data-act="copy-all-paragraphs">📝 Copiar antecedentes redactados</button>
      <button class="btn ghost small" data-act="export" data-format="bib">BibTeX</button>
      <button class="btn ghost small" data-act="export" data-format="ris">RIS</button>
      <button class="btn ghost small" data-act="export" data-format="csv">Excel (CSV)</button>
    </div>
  </section>
  ${group("🦙 Antecedentes nacionales", pe, goals.national)}
  ${group("🌐 Antecedentes internacionales", other, goals.international)}`;
}

// ---------------------------------------------------------------- Fuentes
export function sourcesView(state) {
  const q = encodeURIComponent(state.query || state.analysis?.keywords?.slice(0, 3).map(k => k.term).join(" ") || "");
  return `
  <section class="card">
    <h2>🛡️ Cómo decido si una fuente es confiable</h2>
    <ul class="trust-legend">
      <li><b>🟢 Confianza alta:</b> artículo en revista con DOI, indexado en PubMed / Europe PMC / DOAJ, o revisión publicada.</li>
      <li><b>🟡 Confianza media:</b> tesis de repositorio universitario (ALICIA, RENATI, La Referencia), libros, informes y ponencias.</li>
      <li><b>🟠 Verificar:</b> preprints (sin revisión por pares) o registros sin revista, DOI ni institución.</li>
      <li><b>🚫 Excluido:</b> prensa, blogs, Wikipedia, Monografías, Studocu, Scribd y similares. No se muestran.</li>
    </ul>
  </section>
  <section class="card">
    <h2>🔌 Repositorios conectados</h2>
    <p class="hint">Se consultan en paralelo cada vez que buscas. Activa o desactiva los que quieras.</p>
    ${["pe", "latam", "intl"].map(region => `<h4 class="mini-title">${SCOPES[region].flag} ${SCOPES[region].label}</h4>
      ${SOURCES.filter(s => s.region === region).map(s => `<label class="source-row">
        <input type="checkbox" data-change="source-toggle" data-id="${s.id}" ${state.settings.sources.includes(s.id) ? "checked" : ""}>
        <span><b>${esc(s.label)}</b><small>${esc(s.description)}</small></span>
        <a href="${esc(s.homepage)}" target="_blank" rel="noopener" title="Sitio oficial">↗</a>
      </label>`).join("")}`).join("")}
  </section>
  <section class="card">
    <h2>🧭 Más fuentes confiables ${q ? `para «${esc(decodeURIComponent(q))}»` : ""}</h2>
    <p class="hint">Estas fuentes no tienen conexión directa: se abren en una pestaña nueva con tu búsqueda ya escrita.</p>
    ${DIRECTORY.map(group => `<h4 class="mini-title">${esc(group.group)}</h4><div class="dir">${group.items.map(item => `<a class="dir-item" href="${esc(item.url(q))}" target="_blank" rel="noopener"><b>${esc(item.name)}</b><small>${esc(item.what)}</small></a>`).join("")}</div>`).join("")}
  </section>`;
}

// ---------------------------------------------------------------- Ajustes
export function settingsView(state, ui) {
  const s = state.settings;
  return `
  <section class="card">
    <h2>🤖 IA gratuita para el Profe</h2>
    <p class="hint">Opcional. Sin IA, el Profe igual te da consejos con reglas a partir de los metadatos. Las claves se guardan solo en este navegador.</p>
    <div class="providers">${Object.entries(PROVIDERS).map(([id, p]) => `<label class="provider ${s.provider === id ? "on" : ""}">
      <input type="radio" name="provider" data-change="provider" value="${id}" ${s.provider === id ? "checked" : ""}>
      <span><b>${esc(p.label)}</b><small>${esc(p.help)}</small>${id === "chrome" ? `<small class="status">Estado en este equipo: <b>${esc(ui.chromeAi || "comprobando…")}</b></small>` : ""}</span>
    </label>`).join("")}</div>
    ${PROVIDERS[s.provider]?.defaultModel ? `<label class="field">Modelo<input data-change="model" value="${esc(s.models[s.provider] || PROVIDERS[s.provider].defaultModel)}"></label>` : ""}
    ${PROVIDERS[s.provider]?.needsKey ? `<label class="field">Clave de API <a href="${esc(PROVIDERS[s.provider].keyUrl)}" target="_blank" rel="noopener">(obtener gratis ↗)</a><input type="password" data-change="key" value="${esc(s.keys[s.provider] || "")}" placeholder="Pega tu clave aquí" autocomplete="off"></label>` : ""}
    ${s.provider === "ollama" ? `<label class="field">Dirección de Ollama<input data-change="ollama-url" value="${esc(s.ollamaUrl)}"></label>` : ""}
    ${s.provider !== "none" ? `<button class="btn soft" data-act="test-ai" ${ui.aiBusy ? "disabled" : ""}>${ui.aiBusy ? "Probando…" : "🔌 Probar conexión"}</button>` : ""}
  </section>

  <section class="card">
    <h2>🎯 Meta de antecedentes</h2>
    <div class="row gap wrap">
      <label class="field small">Nacionales<input type="number" min="1" max="50" data-change="goal" data-key="national" value="${s.goals.national}"></label>
      <label class="field small">Internacionales<input type="number" min="1" max="50" data-change="goal" data-key="international" value="${s.goals.international}"></label>
      <label class="field small">Antigüedad máx. (años)<input type="number" min="1" max="30" data-change="goal" data-key="years" value="${s.goals.years}"></label>
    </div>
  </section>

  <section class="card">
    <h2>⚡ Preferencias</h2>
    <label class="check"><input type="checkbox" data-change="pref" data-key="autoSearch" ${s.autoSearch ? "checked" : ""}> Buscar automáticamente al capturar texto de una página</label>
    <label class="check"><input type="checkbox" data-change="pref" data-key="preferPeru" ${s.preferPeru ? "checked" : ""}> Dar un pequeño impulso a los estudios peruanos en el orden</label>
    <label class="field">Clave de OpenAlex (opcional, gratis)<input type="password" data-change="openalex-key" value="${esc(s.openalexKey)}" placeholder="Solo si OpenAlex muestra límite de uso" autocomplete="off"></label>
  </section>

  <section class="card">
    <h2>💾 Tus datos</h2>
    <p class="hint">Todo se guarda localmente en este navegador. Nada pasa por un servidor propio.</p>
    <div class="row gap wrap">
      <button class="btn soft small" data-act="backup">Descargar respaldo</button>
      <button class="btn ghost small danger" data-act="reset-all">Borrar todo</button>
    </div>
    <p class="muted small">Academic Finder IA · versión 3.0.0</p>
  </section>`;
}

export { timeAgo, antecedentParagraph };

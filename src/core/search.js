// Orquesta la búsqueda en todas las fuentes, deduplica, descarta prensa y puntúa.
import { normalize, queryTerms } from "./keywords.js";
import { enrich, isPress } from "./trust.js";

const CURRENT_YEAR = new Date().getFullYear();

export function identity(doc) {
  if (doc.doi) return `doi:${doc.doi}`;
  return `t:${normalize(doc.title).replace(/[^a-z0-9]+/g, " ").trim().slice(0, 120)}|${doc.year || ""}`;
}

function merge(a, b) {
  const pick = (x, y) => (String(x || "").length >= String(y || "").length ? x : y);
  return {
    ...a,
    abstract: pick(a.abstract, b.abstract),
    authors: a.authors.length >= b.authors.length ? a.authors : b.authors,
    institutions: [...new Set([...a.institutions, ...b.institutions])].slice(0, 6),
    countries: [...new Set([...a.countries, ...b.countries])],
    venue: a.venue || b.venue,
    doi: a.doi || b.doi,
    url: a.url || b.url,
    pdfUrl: a.pdfUrl || b.pdfUrl,
    openAccess: a.openAccess || b.openAccess,
    citations: Math.max(a.citations, b.citations),
    keywords: [...new Set([...a.keywords, ...b.keywords])].slice(0, 14),
    type: a.type === "other" ? b.type : a.type,
    year: a.year || b.year,
    provenance: [...a.provenance, ...b.provenance]
  };
}

/** Puntuación de relevancia (0-100) explicable. */
export function score(doc, terms, phrases, preferPeru) {
  const title = normalize(doc.title);
  const body = normalize(`${doc.abstract} ${doc.keywords.join(" ")}`);
  const hitsTitle = terms.filter(term => title.includes(term)).length;
  const hitsBody = terms.filter(term => body.includes(term)).length;
  const coverage = terms.length ? (hitsTitle * 1.6 + hitsBody) / (terms.length * 2.6) : 0.5;
  const phraseHits = phrases.filter(p => title.includes(p) || body.includes(p)).length;
  const parts = {
    coincidencia: Math.round(Math.min(1, coverage) * 45),
    frases: Math.min(15, phraseHits * 8),
    confianza: { alta: 15, media: 10, revisar: 3 }[doc.trust] || 5,
    citas: Math.round(Math.min(10, Math.log10(doc.citations + 1) * 4)),
    actualidad: doc.year ? Math.max(0, 10 - Math.max(0, CURRENT_YEAR - doc.year)) : 0,
    contexto: preferPeru && doc.scope === "pe" ? 5 : doc.abstract ? 3 : 0
  };
  return { relevance: Math.min(100, Object.values(parts).reduce((a, b) => a + b, 0)), scoreParts: parts };
}

/**
 * Ejecuta la búsqueda y llama onUpdate cada vez que una fuente responde,
 * para que la pantalla se vaya llenando de forma progresiva.
 */
export async function runSearch({ query, phrases = [], sources, ctx, preferPeru = true, onSource, onUpdate, signal }) {
  const terms = queryTerms(query);
  const normPhrases = phrases.map(normalize);
  const byId = new Map();
  let discarded = 0;
  const queue = [...sources];
  const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      if (signal?.aborted) return;
      const source = queue.shift();
      const started = performance.now();
      onSource?.(source.id, { status: "loading" });
      try {
        const docs = await source.search(query, ctx);
        if (signal?.aborted) return;
        let kept = 0;
        docs.forEach(raw => {
          if (!raw.title || raw.title === "Sin título") return;
          if (isPress(raw.url)) { discarded++; return; }
          const key = identity(raw);
          byId.set(key, byId.has(key) ? merge(byId.get(key), raw) : raw);
          kept++;
        });
        onSource?.(source.id, { status: "done", count: kept, ms: Math.round(performance.now() - started) });
      } catch (error) {
        onSource?.(source.id, { status: "error", message: error.message || "Sin respuesta" });
      }
      onUpdate?.(finalize(byId, terms, normPhrases, preferPeru), discarded);
    }
  });
  await Promise.all(workers);
  return { results: finalize(byId, terms, normPhrases, preferPeru), discarded };
}

function finalize(byId, terms, phrases, preferPeru) {
  return [...byId.values()].map(doc => {
    const enriched = enrich(doc);
    return { ...enriched, ...score(enriched, terms, phrases, preferPeru) };
  });
}

/** Filtro local sobre los resultados ya cargados (no vuelve a consultar). */
export function applyFilters(results, filters) {
  const phrase = normalize(filters.text || "").trim();
  const words = phrase.startsWith("\"") ? [phrase.replace(/"/g, "")] : phrase.split(/\s+/).filter(Boolean);
  return results.filter(doc => {
    if (filters.scope && filters.scope !== "all" && doc.scope !== filters.scope) return false;
    if (filters.trust && filters.trust !== "all" && doc.trust !== filters.trust) return false;
    if (filters.types?.length && !filters.types.includes(doc.type)) return false;
    if (filters.openAccess && !doc.openAccess) return false;
    if (filters.from && (!doc.year || doc.year < Number(filters.from))) return false;
    if (filters.to && (!doc.year || doc.year > Number(filters.to))) return false;
    if (filters.source && filters.source !== "all" && !doc.provenance.some(p => p.source === filters.source)) return false;
    if (words.length) {
      const haystack = normalize(`${doc.title} ${doc.abstract} ${doc.authors.join(" ")} ${doc.keywords.join(" ")} ${doc.venue} ${doc.institutions.join(" ")}`);
      if (!words.every(word => haystack.includes(word))) return false;
    }
    return true;
  });
}

export function sortResults(results, sort) {
  const by = {
    relevance: (a, b) => b.relevance - a.relevance,
    recent: (a, b) => (b.year || 0) - (a.year || 0) || b.relevance - a.relevance,
    cited: (a, b) => b.citations - a.citations,
    trust: (a, b) => ({ alta: 3, media: 2, revisar: 1 }[b.trust] - { alta: 3, media: 2, revisar: 1 }[a.trust]) || b.relevance - a.relevance
  }[sort] || (() => 0);
  return [...results].sort(by);
}

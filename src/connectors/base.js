// Utilidades comunes de los conectores.

export async function fetchJson(url, { timeout = 15000, headers = {}, method = "GET", body } = {}) {
  const response = await fetchWithTimeout(url, { timeout, headers: { Accept: "application/json", ...headers }, method, body });
  return response.json();
}

export async function fetchText(url, { timeout = 15000, headers = {} } = {}) {
  const response = await fetchWithTimeout(url, { timeout, headers });
  return response.text();
}

async function fetchWithTimeout(url, { timeout, ...options }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (response.status === 429) throw new Error("Límite de consultas alcanzado; intenta en un minuto.");
    if (!response.ok) throw new Error(`El servidor respondió ${response.status}.`);
    return response;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Tardó demasiado en responder.");
    if (error instanceof TypeError) throw new Error("No respondió: puede estar saturada o bloquear el acceso desde la web.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const clean = value => String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
export const yearOf = value => Number(String(value || "").match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]) || null;
export const cleanDoi = value => String(value || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:/i, "").trim().toLowerCase();

/** Documento normalizado: todos los conectores devuelven esta forma. */
export function makeDoc(raw) {
  const doi = cleanDoi(raw.doi);
  return {
    id: raw.id,
    source: raw.source,
    title: clean(raw.title) || "Sin título",
    abstract: clean(raw.abstract),
    authors: (raw.authors || []).map(clean).filter(Boolean),
    year: raw.year || yearOf(raw.date),
    date: raw.date || "",
    type: raw.type || "other",
    language: raw.language || "",
    venue: clean(raw.venue),
    publisher: clean(raw.publisher),
    institutions: [...new Set((raw.institutions || []).map(clean).filter(Boolean))],
    countries: raw.countries || [],
    doi,
    url: raw.url || (doi ? `https://doi.org/${doi}` : ""),
    pdfUrl: raw.pdfUrl || "",
    openAccess: Boolean(raw.openAccess || raw.pdfUrl),
    citations: Number(raw.citations || 0),
    keywords: (raw.keywords || []).map(clean).filter(Boolean).slice(0, 12),
    provenance: [{ source: raw.source, id: raw.id }]
  };
}

/** Traduce los formatos de VuFind / DSpace / Crossref / OpenAlex a nuestros tipos. */
export function mapType(value = "") {
  const v = String(value).toLowerCase();
  if (v.includes("bachelor") || v.includes("licenciatura") || v.includes("pregrado") || v.includes("titulo profesional")) return "thesis-bachelor";
  if (v.includes("master") || v.includes("maestr")) return "thesis-master";
  if (v.includes("doctor") || v.includes("phd")) return "thesis-doctoral";
  if (v.includes("thesis") || v.includes("tesis") || v.includes("dissertation")) return "thesis";
  if (v.includes("review")) return "review";
  if (v.includes("preprint") || v.includes("posted-content") || v.includes("workingpaper")) return "preprint";
  if (v.includes("chapter") || v.includes("bookpart") || v.includes("book-part")) return "chapter";
  if (v.includes("book") || v.includes("monograph")) return "book";
  if (v.includes("conference") || v.includes("proceeding")) return "conference";
  if (v.includes("report")) return "report";
  if (v.includes("dataset")) return "dataset";
  if (v.includes("software")) return "software";
  if (v.includes("article") || v.includes("journal")) return "article";
  return "other";
}

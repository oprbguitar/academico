// Repositorios peruanos y latinoamericanos (VuFind REST API, abiertos y con CORS).
import { fetchJson, makeDoc, mapType, yearOf } from "./base.js";

const FIELDS = ["id", "title", "authors", "formats", "publicationDates", "urls", "summary", "institutions", "languages", "subjects"];
const LANG = { spa: "es", eng: "en", por: "pt", fra: "fr" };

function authorsOf(record) {
  const groups = record.authors || {};
  return [...Object.keys(groups.primary || {}), ...Object.keys(groups.secondary || {})]
    .filter(name => !/asesor|advisor|jurado/i.test(JSON.stringify((groups.secondary || {})[name] || {})));
}

async function vufindSearch(base, query, ctx, source, defaultCountry) {
  const params = new URLSearchParams({ lookfor: query, type: "AllFields", limit: "30", sort: "relevance" });
  FIELDS.forEach(field => params.append("field[]", field));
  if (ctx.from || ctx.to) params.append("filter[]", `publishDate:"[${ctx.from || "*"} TO ${ctx.to || "*"}]"`);
  const data = await fetchJson(`${base}/api/v1/search?${params}`);
  return (data.records || []).map(record => {
    const country = defaultCountry || String(record.id || "").slice(0, 2).toUpperCase();
    const url = (record.urls || []).map(u => u.url).find(u => /handle|bitstream|article|view/.test(u)) || record.urls?.[0]?.url || "";
    return makeDoc({
      id: `${source}:${record.id}`,
      source,
      title: record.title,
      abstract: (record.summary || []).join(" "),
      authors: authorsOf(record),
      institutions: record.institutions,
      countries: /^[A-Z]{2}$/.test(country) ? [country] : [],
      year: yearOf(record.publicationDates?.[0]),
      type: mapType((record.formats || []).join(" ")),
      language: LANG[record.languages?.[0]] || record.languages?.[0] || "",
      url: url || `${base}/Record/${encodeURIComponent(record.id)}`,
      pdfUrl: (record.urls || []).map(u => u.url).find(u => /\.pdf($|\?)|bitstream/i.test(u)) || "",
      openAccess: true,
      keywords: (record.subjects || []).flat()
    });
  });
}

export const alicia = {
  id: "alicia", label: "ALICIA (CONCYTEC)", region: "pe", kind: "documents", defaultOn: true,
  description: "Repositorio nacional del Perú: tesis, artículos e informes de universidades e institutos peruanos (incluye lo que se reporta a RENATI).",
  homepage: "https://alicia.concytec.gob.pe",
  search: (query, ctx) => vufindSearch("https://alicia.concytec.gob.pe/vufind", query, ctx, "ALICIA (CONCYTEC)", "PE")
};

export const laReferencia = {
  id: "lareferencia", label: "La Referencia", region: "latam", kind: "documents", defaultOn: true,
  description: "Red federada de repositorios de 12 países de América Latina (tesis y artículos de acceso abierto).",
  homepage: "https://www.lareferencia.info",
  search: (query, ctx) => vufindSearch("https://buscador.lareferencia.info", query, ctx, "La Referencia", "")
};

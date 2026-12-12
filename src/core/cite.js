// Citas APA 7, BibTeX, RIS y CSV, y "ficha de antecedente" extraída del resumen.
import { TYPE_LABELS } from "./trust.js";

/** Convierte "Gómez Guizado, Guillermo Luis" o "Guillermo Gómez" en "Gómez Guizado, G. L." */
export function apaAuthor(name) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  let family, given;
  if (raw.includes(",")) {
    [family, given] = raw.split(",").map(s => s.trim());
  } else {
    const parts = raw.split(/\s+/);
    if (parts.length === 1) return parts[0];
    // En nombres hispanos de 4 partes se asume dos nombres + dos apellidos.
    const familyCount = parts.length >= 4 ? 2 : 1;
    family = parts.slice(-familyCount).join(" ");
    given = parts.slice(0, -familyCount).join(" ");
  }
  const initials = String(given || "").split(/[\s-]+/).filter(Boolean).map(part => `${part[0].toUpperCase()}.`).join(" ");
  return initials ? `${family}, ${initials}` : family;
}

function apaAuthors(authors) {
  const list = authors.map(apaAuthor).filter(Boolean);
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  if (list.length <= 20) return `${list.slice(0, -1).join(", ")}, & ${list.at(-1)}`;
  return `${list.slice(0, 19).join(", ")}, … ${list.at(-1)}`;
}

export function apa(doc) {
  const authors = apaAuthors(doc.authors) || doc.institutions[0] || doc.venue || "Autor desconocido";
  const year = doc.year ? `(${doc.year})` : "(s. f.)";
  const link = doc.doi ? `https://doi.org/${doc.doi}` : doc.url;
  if (doc.type.startsWith("thesis")) {
    const grade = { "thesis-bachelor": "Tesis de licenciatura", "thesis-master": "Tesis de maestría", "thesis-doctoral": "Tesis doctoral" }[doc.type] || "Tesis";
    const inst = doc.institutions[0] || doc.publisher || "Institución no indicada";
    return `${authors} ${year}. ${doc.title} [${grade}, ${inst}]. ${link}`.trim();
  }
  if (["book", "report"].includes(doc.type)) {
    return `${authors} ${year}. ${doc.title}. ${doc.publisher || doc.institutions[0] || ""}. ${link}`.replace(/\.\s*\./g, ".").trim();
  }
  const venue = doc.venue ? ` ${doc.venue}.` : "";
  return `${authors} ${year}. ${doc.title}.${venue} ${link}`.trim();
}

const bibKey = doc => `${(doc.authors[0] || "anon").split(/[\s,]+/)[0].normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase()}${doc.year || ""}`;

export function bibtex(doc) {
  const kind = { article: "article", review: "article", book: "book", chapter: "incollection", conference: "inproceedings", "thesis-master": "mastersthesis", "thesis-doctoral": "phdthesis", "thesis-bachelor": "mastersthesis", thesis: "phdthesis", report: "techreport" }[doc.type] || "misc";
  const fields = {
    title: doc.title,
    author: doc.authors.join(" and "),
    year: doc.year,
    journal: kind === "article" ? doc.venue : "",
    school: kind.endsWith("thesis") ? doc.institutions[0] : "",
    publisher: doc.publisher,
    doi: doc.doi,
    url: doc.url
  };
  const body = Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `  ${k} = {${String(v).replace(/[{}]/g, "")}}`).join(",\n");
  return `@${kind}{${bibKey(doc)},\n${body}\n}`;
}

export function ris(doc) {
  const type = { article: "JOUR", review: "JOUR", book: "BOOK", chapter: "CHAP", conference: "CONF", report: "RPRT", dataset: "DATA" }[doc.type] || (doc.type.startsWith("thesis") ? "THES" : "GEN");
  const lines = [`TY  - ${type}`, `TI  - ${doc.title}`, ...doc.authors.map(a => `AU  - ${a}`)];
  if (doc.year) lines.push(`PY  - ${doc.year}`);
  if (doc.venue) lines.push(`JO  - ${doc.venue}`);
  if (doc.doi) lines.push(`DO  - ${doc.doi}`);
  if (doc.url) lines.push(`UR  - ${doc.url}`);
  if (doc.abstract) lines.push(`AB  - ${doc.abstract}`);
  lines.push("ER  - ");
  return lines.join("\n");
}

export function csv(docs) {
  const head = ["Ámbito", "Tipo", "Autores", "Año", "Título", "Revista/Institución", "DOI", "Enlace", "Confianza", "Cita APA"];
  const rows = docs.map(d => [d.scope === "pe" ? "Nacional" : d.scope === "latam" ? "Latinoamérica" : "Internacional", TYPE_LABELS[d.type], d.authors.join("; "), d.year || "", d.title, d.venue || d.institutions[0] || "", d.doi, d.url, d.trust, apa(d)]);
  return [head, ...rows].map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

// --- Ficha de antecedente (extracción por reglas a partir del resumen) ---
const CUES = {
  objetivo: /\b(objetivo|se propuso|tuvo como fin|tiene como fin|buscó|busca determinar|aim|objective|purpose|we (?:aim|sought)|this (?:study|paper) (?:aims|examines|investigates))/i,
  metodo: /\b(m[eé]todo|metodolog|enfoque|dise[nñ]o|muestra|participantes|encuesta|entrevista|cuestionario|transversal|longitudinal|cohorte|experimental|cuasi|correlacional|descriptiv|revisi[oó]n sistem|meta-?an[aá]lisis|cualitativ|cuantitativ|method|sample|survey|interview|cross-sectional|randomi[sz]ed|regression|design)/i,
  resultados: /\b(resultados?|se encontr|se hall|se evidenci|mostr[oó]|revel[oó]|indican|significativ|p\s*[<=]|results?|found|showed|revealed|significant|associated)/i,
  conclusion: /\b(conclu|en suma|finalmente|se recomienda|implica|suggests?|we conclude|in conclusion|these findings)/i
};

export function ficha(doc) {
  const sentences = String(doc.abstract || "").split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿])/).map(s => s.trim()).filter(s => s.length > 25);
  const out = { objetivo: "", metodo: "", resultados: "", conclusion: "" };
  const used = new Set();
  Object.entries(CUES).forEach(([key, regex]) => {
    const index = sentences.findIndex((s, i) => !used.has(i) && regex.test(s));
    if (index >= 0) { out[key] = sentences[index]; used.add(index); }
  });
  if (!out.objetivo && sentences[0] && !used.has(0)) out.objetivo = sentences[0];
  if (!out.conclusion && sentences.length > 2 && !used.has(sentences.length - 1)) out.conclusion = sentences.at(-1);
  return out;
}

/** Párrafo de antecedente redactado en el formato habitual de tesis peruanas. */
export function antecedentParagraph(doc) {
  const f = ficha(doc);
  const first = doc.authors[0] ? apaAuthor(doc.authors[0]).split(",")[0] : (doc.institutions[0] || "El autor");
  const etal = doc.authors.length > 2 ? " et al." : doc.authors.length === 2 ? ` y ${apaAuthor(doc.authors[1]).split(",")[0]}` : "";
  const where = doc.type.startsWith("thesis") ? `en su ${TYPE_LABELS[doc.type].toLowerCase()}${doc.institutions[0] ? ` (${doc.institutions[0]})` : ""}` : doc.venue ? `en un trabajo publicado en ${doc.venue}` : "en su investigación";
  const parts = [`${first}${etal} (${doc.year || "s. f."}), ${where}, titulado «${doc.title}».`];
  if (f.objetivo) parts.push(`Objetivo: ${f.objetivo}`);
  if (f.metodo) parts.push(`Metodología: ${f.metodo}`);
  if (f.resultados) parts.push(`Resultados: ${f.resultados}`);
  if (f.conclusion) parts.push(`Conclusión: ${f.conclusion}`);
  if (parts.length === 1) parts.push("(El resumen no estaba disponible: revisa el documento completo para completar objetivo, método y resultados.)");
  return parts.join(" ");
}

// Clasifica cada documento: tipo legible, ámbito (Perú / Latinoamérica / Internacional)
// y nivel de confianza académica, con una explicación en lenguaje claro.
import { normalize } from "./keywords.js";

export const TYPE_LABELS = {
  article: "Artículo científico",
  review: "Revisión / estado del arte",
  "thesis-bachelor": "Tesis de pregrado",
  "thesis-master": "Tesis de maestría",
  "thesis-doctoral": "Tesis doctoral",
  thesis: "Tesis",
  book: "Libro",
  chapter: "Capítulo de libro",
  conference: "Ponencia / congreso",
  report: "Informe técnico",
  preprint: "Preprint (sin revisión por pares)",
  dataset: "Conjunto de datos",
  software: "Software",
  other: "Otro documento"
};

export const TYPE_GROUPS = {
  articulos: { label: "Artículos", types: ["article", "review"] },
  tesis: { label: "Tesis", types: ["thesis", "thesis-bachelor", "thesis-master", "thesis-doctoral"] },
  libros: { label: "Libros", types: ["book", "chapter"] },
  informes: { label: "Informes y ponencias", types: ["report", "conference"] },
  preprints: { label: "Preprints", types: ["preprint"] },
  datos: { label: "Datos y software", types: ["dataset", "software"] }
};

export const SCOPES = {
  pe: { label: "Perú", flag: "🦙", hint: "Nacional" },
  latam: { label: "Latinoamérica", flag: "🌎", hint: "Regional" },
  intl: { label: "Internacional", flag: "🌐", hint: "Internacional" }
};

const LATAM = new Set(["AR", "BO", "BR", "CL", "CO", "CR", "CU", "DO", "EC", "GT", "HN", "MX", "NI", "PA", "PY", "SV", "UY", "VE", "PR"]);
const PERU_WORDS = ["peru", "peruano", "peruana", "peruanos", "peruanas", "lima", "arequipa", "cusco", "cuzco", "puno", "piura", "loreto", "junin", "huancayo", "trujillo", "chiclayo", "ayacucho", "cajamarca", "huanuco", "ucayali", "iquitos", "tacna", "ica", "callao", "apurimac", "amazonas peru", "ancash", "pasco", "moquegua", "madre de dios", "san martin", "tumbes", "huancavelica"];

// Dominios de prensa y blogs: nunca se muestran como fuente académica.
const PRESS = ["elcomercio.pe", "larepublica.pe", "rpp.pe", "peru21.pe", "trome.pe", "correo.pe", "diariocorreo.pe", "expreso.com.pe", "gestion.pe", "infobae.com", "andina.pe", "canaln.pe", "americatv.com.pe", "latina.pe", "exitosanoticias.pe", "wapa.pe", "bbc.com", "cnn.com", "elpais.com", "nytimes.com", "theguardian.com", "medium.com", "blogspot.com", "wordpress.com", "monografias.com", "rincondelvago.com", "buenastareas.com", "studocu.com", "scribd.com", "slideshare.net", "wikipedia.org", "brainly"];

export function isPress(url = "") {
  const host = String(url).toLowerCase();
  return PRESS.some(domain => host.includes(domain));
}

export function detectScope(doc) {
  const countries = (doc.countries || []).map(code => String(code).toUpperCase());
  if (countries.includes("PE")) return { scope: "pe", reason: "Autoría o repositorio peruano" };
  const text = ` ${normalize(`${doc.title} ${doc.abstract} ${(doc.keywords || []).join(" ")}`)} `;
  if (PERU_WORDS.some(word => text.includes(` ${word} `) || text.includes(` ${word},`) || text.includes(` ${word}.`))) {
    return { scope: "pe", reason: "Estudio realizado o contextualizado en el Perú" };
  }
  if (countries.some(code => LATAM.has(code))) return { scope: "latam", reason: "Autoría o repositorio latinoamericano" };
  return { scope: "intl", reason: "Producción internacional" };
}

/**
 * Nivel de confianza:
 *  alta    → revistas arbitradas con DOI, bases biomédicas, DOAJ, revisiones.
 *  media   → tesis de repositorios institucionales, libros, informes, ponencias, datos con DOI.
 *  revisar → preprints o registros sin revista, DOI ni institución identificable.
 */
export function assessTrust(doc) {
  const reasons = [];
  let level = "media";
  const peerReviewedSources = ["PubMed", "Europe PMC", "DOAJ"];
  if (doc.type === "preprint") {
    level = "revisar";
    reasons.push("Es un preprint: aún no pasó revisión por pares.");
  } else if (["article", "review"].includes(doc.type) && (doc.doi || peerReviewedSources.includes(doc.source)) && doc.venue) {
    level = "alta";
    reasons.push(`Publicado en la revista «${doc.venue}».`);
    if (doc.doi) reasons.push("Tiene DOI (identificador permanente verificable).");
    if (peerReviewedSources.includes(doc.source)) reasons.push(`Indexado en ${doc.source}, base con control editorial.`);
  } else if (doc.type.startsWith("thesis")) {
    reasons.push("Tesis depositada en un repositorio universitario.");
    if (doc.source === "ALICIA (CONCYTEC)") reasons.push("Registrada en ALICIA, el repositorio nacional del CONCYTEC.");
    if (doc.type === "thesis-doctoral" || doc.type === "thesis-master") reasons.push("Tesis de posgrado: suele tener mayor rigor metodológico.");
  } else {
    if (doc.doi) reasons.push("Tiene DOI.");
    if (doc.institutions?.length) reasons.push(`Institución: ${doc.institutions[0]}.`);
    if (doc.venue) reasons.push(`Publicado en ${doc.venue}.`);
  }
  if (level === "media" && !doc.doi && !doc.venue && !(doc.institutions || []).length && !doc.type.startsWith("thesis")) {
    level = "revisar";
    reasons.push("No se identificó revista, DOI ni institución: verifica antes de citar.");
  }
  if (doc.citations > 50) reasons.push(`Citado ${doc.citations} veces por otros trabajos.`);
  reasons.push(`Recuperado de ${doc.provenance.map(item => item.source).filter((v, i, a) => a.indexOf(v) === i).join(", ")}.`);
  return { level, reasons };
}

export const TRUST_LABELS = {
  alta: { label: "Confianza alta", icon: "🟢" },
  media: { label: "Confianza media", icon: "🟡" },
  revisar: { label: "Verificar", icon: "🟠" }
};

export function enrich(doc) {
  const { scope, reason } = detectScope(doc);
  const trust = assessTrust(doc);
  return { ...doc, scope, scopeReason: reason, trust: trust.level, trustReasons: trust.reasons };
}

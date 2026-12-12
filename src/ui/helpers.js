import { normalize } from "../core/keywords.js";

export const esc = value => String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

/** Resalta términos sin importar tildes ni mayúsculas. Escapa el HTML de forma segura. */
export function highlight(text, terms) {
  const raw = String(text ?? "");
  const list = (terms || []).map(normalize).filter(term => term.length > 2);
  if (!list.length || !raw) return esc(raw);
  const norm = normalize(raw);
  // normalize() conserva la longitud en textos latinos (NFD + quitar marcas), así que los índices coinciden en casi todos los casos.
  if (norm.length !== raw.length) return esc(raw);
  const ranges = [];
  list.forEach(term => {
    let index = norm.indexOf(term);
    while (index !== -1) { ranges.push([index, index + term.length]); index = norm.indexOf(term, index + term.length); }
  });
  if (!ranges.length) return esc(raw);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  ranges.forEach(range => { const last = merged.at(-1); if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]); else merged.push([...range]); });
  let out = "", cursor = 0;
  merged.forEach(([start, end]) => { out += esc(raw.slice(cursor, start)) + `<mark>${esc(raw.slice(start, end))}</mark>`; cursor = end; });
  return out + esc(raw.slice(cursor));
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function excerpt(text, terms, size = 320) {
  const raw = String(text || "");
  if (raw.length <= size) return raw;
  const norm = normalize(raw);
  const first = (terms || []).map(t => norm.indexOf(normalize(t))).filter(i => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, first - 80);
  return `${start ? "…" : ""}${raw.slice(start, start + size).trim()}…`;
}

export function timeAgo(iso) {
  if (!iso) return "";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "hace un momento";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

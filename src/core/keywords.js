// Extracción de palabras clave y frases a partir de un texto pegado o capturado.
// Funciona 100 % local: no envía el texto a ningún servidor.

const STOP_ES = `a al algo algunas algunos ante antes aquel aquella aquellas aquellos aqui aquí asi así aun aún cada casi como cómo con contra cual cuál cuales cuando cuándo de del desde donde dónde dos el él ella ellas ellos en entre era eran es esa esas ese eso esos esta está estaba estado estan están estar este esto estos fue fueron ha había han hasta hay la las le les lo los mas más me mi mis mucho muy nada ni no nos nosotros o otra otras otro otros para pero poco por porque que qué quien quién quienes se sea según ser si sí sido sin sino sobre su sus tal también tan tanto te tiene tienen todo todos tu tus un una unas uno unos y ya yo cuyo cuya dicho dicha mismo misma mediante través respecto así cual cuales tras sus siendo hace hacer puede pueden debe deben cual sea son será serán sería fue han habían haber tanto cuanto e u además asimismo sin embargo mientras durante incluso solo sólo cada vez ser tener tenía otro`;
const STOP_EN = `a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your also may might must shall within without upon however therefore thus whereas among across per via`;
// Palabras muy frecuentes en textos académicos que no ayudan a buscar.
const ACADEMIC_NOISE = `estudio estudios investigación investigaciones análisis resultados resultado objetivo objetivos método métodos metodología conclusión conclusiones presente trabajo artículo autor autores tesis capítulo página tabla figura forma parte manera tipo nivel caso casos datos información base general particular importante principal principales necesario mayor menor relación existe existen realizar realizó realizado realizada permite permitió obtener obtuvo encontró muestra muestran mostró study studies research paper article results result objective method methods conclusion conclusions data based using used use show shows showed found findings approach analysis effect effects new two one three year years also however et al problema problemas continúa continua sigue siendo considerando considera actualmente año años mediante través aspecto aspectos tema temas sentido punto puntos según dicho hecho vez veces gran grande primer primera segundo segunda último última mejor peor alto alta bajo baja actual nuevo nueva`;

const STOP = new Set(`${STOP_ES} ${STOP_EN}`.split(/\s+/));
const NOISE = new Set(ACADEMIC_NOISE.split(/\s+/));

export function normalize(text) {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function tokens(text) {
  return String(text || "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/10\.\d{4,9}\/\S+/g, " ")
    .split(/[^\p{L}\p{N}-]+/u)
    .map(word => word.replace(/^-+|-+$/g, ""))
    .filter(Boolean);
}

export function detectLanguage(text) {
  const words = tokens(text).map(word => word.toLowerCase());
  let es = 0, en = 0;
  const esMarks = new Set(["el", "la", "de", "que", "y", "los", "las", "del", "en", "por", "para", "con", "una"]);
  const enMarks = new Set(["the", "of", "and", "to", "in", "is", "that", "for", "with", "on", "are", "this"]);
  words.forEach(word => { if (esMarks.has(word)) es++; if (enMarks.has(word)) en++; });
  if (!es && !en) return "es";
  return es >= en ? "es" : "en";
}

export function findDoi(text) {
  return String(text || "").match(/10\.\d{4,9}\/[^\s"'<>]+/)?.[0]?.replace(/[.,;)\]]+$/, "") || "";
}

const isStop = word => STOP.has(word.toLowerCase());
const isNoise = word => NOISE.has(word.toLowerCase());
const usable = word => word.length > 2 && !/^\d+$/.test(word) && !isStop(word);

/**
 * Devuelve { keywords, phrases, language, doi, wordCount }.
 * keywords: términos individuales relevantes. phrases: grupos de 2-3 palabras que se repiten
 * o que tienen forma de concepto ("anemia ferropénica", "rendimiento académico").
 */
export function extractKeywords(text, { max = 14 } = {}) {
  const words = tokens(text);
  const wordCount = words.length;
  const language = detectLanguage(text);
  const doi = findDoi(text);
  if (!wordCount) return { keywords: [], phrases: [], language, doi, wordCount };

  // Texto corto: la frase completa ya es la consulta.
  if (wordCount <= 6) {
    const clean = words.filter(usable);
    return {
      keywords: [...new Set(clean.map(word => word.toLowerCase()))].map(term => ({ term, score: 1 })),
      phrases: clean.length > 1 ? [{ term: words.join(" ").toLowerCase(), score: 1 }] : [],
      language, doi, wordCount
    };
  }

  const freq = new Map();
  const display = new Map();
  const firstPos = new Map();
  words.forEach((raw, index) => {
    if (!usable(raw)) return;
    const key = normalize(raw);
    freq.set(key, (freq.get(key) || 0) + 1);
    if (!display.has(key) || /^[A-ZÁÉÍÓÚÑ]{2,}$/.test(raw)) display.set(key, /^[A-ZÁÉÍÓÚÑ]{2,6}$/.test(raw) ? raw : raw.toLowerCase());
    if (!firstPos.has(key)) firstPos.set(key, index);
  });

  const scoreWord = key => {
    const f = freq.get(key) || 0;
    const lengthBonus = Math.min(1.6, 0.6 + key.length / 10);
    const early = firstPos.get(key) < wordCount * 0.15 ? 1.25 : 1; // títulos y primeras líneas pesan más
    const noise = isNoise(key) || isNoise(display.get(key) || "") ? 0.25 : 1;
    const acronym = /^[A-ZÁÉÍÓÚÑ]{2,6}$/.test(display.get(key) || "") ? 1.4 : 1;
    // Verbos (gerundios, infinitivos) y adverbios ayudan poco a buscar.
    const verbish = /(ando|iendo|mente|aron|ieron|aba|aban)$/.test(key) || (/(ar|er|ir)$/.test(key) && key.length > 6) ? 0.35 : 1;
    return f * lengthBonus * early * noise * acronym * verbish;
  };

  // Frases de 2 y 3 palabras: no empiezan ni terminan con palabra vacía.
  const phraseFreq = new Map();
  const phraseDisplay = new Map();
  for (let size = 2; size <= 3; size++) {
    for (let i = 0; i + size <= words.length; i++) {
      const slice = words.slice(i, i + size);
      if (!usable(slice[0]) || !usable(slice[size - 1])) continue;
      if (slice.some(word => /^\d+$/.test(word))) continue;
      // En trigramas solo se admite «de/del/y» en medio («calidad de vida», «salud y nutrición»).
      if (size === 3 && isStop(slice[1]) && !["de", "del", "y", "of", "and"].includes(slice[1].toLowerCase())) continue;
      if (size === 3 && !isStop(slice[1]) && !usable(slice[1])) continue;
      if (slice.some(word => /(ando|iendo|mente)$/i.test(word))) continue;
      if (slice.filter(word => isNoise(word)).length >= size - 1) continue;
      const key = normalize(slice.join(" "));
      phraseFreq.set(key, (phraseFreq.get(key) || 0) + 1);
      if (!phraseDisplay.has(key)) phraseDisplay.set(key, slice.join(" ").toLowerCase());
    }
  }

  const keywords = [...freq.keys()]
    .map(key => ({ term: display.get(key), key, score: scoreWord(key) }))
    .filter(item => !isNoise(item.key))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ term, score }) => ({ term, score: Math.round(score * 10) / 10 }));

  const phrases = [...phraseFreq.entries()]
    .filter(([key, count]) => count >= 2 || (wordCount < 120 && !key.split(" ").some(part => isNoise(part))))
    .map(([key, count]) => {
      const parts = key.split(" ").filter(part => !STOP.has(part));
      const inner = parts.reduce((sum, part) => sum + scoreWord(part), 0) / Math.max(parts.length, 1);
      return { term: phraseDisplay.get(key), score: Math.round((count * 1.5 + inner) * 10) / 10 };
    })
    .sort((a, b) => b.score - a.score)
    .filter((item, index, list) => !list.slice(0, index).some(prev => prev.term.includes(item.term) || item.term.includes(prev.term)))
    .slice(0, 8);

  return { keywords, phrases, language, doi, wordCount };
}

/** Construye la consulta de búsqueda a partir de los términos elegidos. */
export function buildQuery(selected, { maxTerms = 5 } = {}) {
  const list = selected.filter(Boolean).slice(0, maxTerms);
  return list.join(" ").replace(/\s+/g, " ").trim();
}

/** Términos (normalizados) que se usan para resaltar y puntuar. */
export function queryTerms(query) {
  return [...new Set(tokens(query).filter(usable).map(normalize))];
}

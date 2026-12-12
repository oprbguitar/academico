// "Profe" sin IA: analiza los resultados cargados y sugiere caminos de investigación.
// Todo se calcula en el navegador a partir de los metadatos reales de las fuentes.
import { normalize, queryTerms } from "../core/keywords.js";

const METHODS = [
  ["Revisión sistemática / metaanálisis", /revisi[oó]n sistem|meta-?an[aá]lisis|systematic review|meta-?analysis|prisma/],
  ["Estudio cuantitativo correlacional", /correlacional|correlaci[oó]n|regresi[oó]n|regression|correlation/],
  ["Estudio transversal / encuesta", /transversal|cross-sectional|encuesta|survey|cuestionario/],
  ["Estudio experimental o cuasiexperimental", /experimental|cuasi|ensayo cl[ií]nico|randomi[sz]ed|controlled trial/],
  ["Cohorte / longitudinal", /cohorte|longitudinal|cohort|seguimiento/],
  ["Cualitativo (entrevistas, casos)", /cualitativ|qualitative|entrevista|interview|grupo focal|focus group|estudio de caso|case study|fenomenol|etnogr/],
  ["Mixto", /m[eé]todos? mixtos?|mixed methods/],
  ["Modelado / simulación", /modelo matem|simulaci[oó]n|simulation|machine learning|aprendizaje autom|deep learning/]
];

const GENERIC = new Set(["peru", "lima", "study", "studies", "analysis", "estudio", "medicine", "biology", "computer science", "psychology", "economics", "business", "education", "sociology", "political science", "geography", "mathematics", "engineering", "physics", "chemistry", "art", "history", "philosophy", "environmental science", "materials science"]);

export function tutorInsights({ results, query, saved = [], goals }) {
  const terms = new Set(queryTerms(query));
  const total = results.length;
  if (!total) return null;

  // 1. Conceptos frecuentes que el usuario aún no está buscando.
  const conceptCount = new Map();
  results.forEach(doc => {
    new Set(doc.keywords.map(k => k.toLowerCase().trim())).forEach(keyword => {
      const key = normalize(keyword);
      if (keyword.length < 4 || keyword.length > 60 || GENERIC.has(key)) return;
      if ([...terms].some(term => key === term || key.split(" ").every(part => terms.has(part)))) return;
      conceptCount.set(keyword, (conceptCount.get(keyword) || 0) + 1);
    });
  });
  const related = [...conceptCount.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([term, count]) => ({ term, count }));

  // 2. Autores que más se repiten (posibles referentes del tema).
  const authorCount = new Map();
  results.forEach(doc => doc.authors.slice(0, 6).forEach(author => {
    const entry = authorCount.get(author) || { name: author, count: 0, citations: 0 };
    entry.count++; entry.citations += doc.citations;
    authorCount.set(author, entry);
  }));
  const authors = [...authorCount.values()].filter(a => a.count >= 2).sort((a, b) => b.count - a.count || b.citations - a.citations).slice(0, 6);

  // 3. Clásicos (más citados) y novedades.
  const classics = [...results].filter(d => d.citations > 0).sort((a, b) => b.citations - a.citations).slice(0, 4);
  const currentYear = new Date().getFullYear();
  const recent = [...results].filter(d => d.year && d.year >= currentYear - 2).sort((a, b) => b.relevance - a.relevance).slice(0, 4);

  // 4. Métodos usados en la literatura encontrada.
  const methods = METHODS.map(([label, regex]) => ({ label, count: results.filter(d => regex.test(normalize(`${d.title} ${d.abstract}`))).length }))
    .filter(m => m.count).sort((a, b) => b.count - a.count);

  // 5. Cobertura geográfica y temporal.
  const scope = { pe: 0, latam: 0, intl: 0 };
  results.forEach(d => { scope[d.scope]++; });
  const years = results.map(d => d.year).filter(Boolean);
  const byYear = {};
  years.forEach(y => { byYear[y] = (byYear[y] || 0) + 1; });
  const lastFive = years.filter(y => y >= currentYear - 4).length;

  // 6. Consejos del Profe.
  const tips = [];
  if (scope.pe < 3) tips.push({ icon: "🦙", text: "Hay pocos antecedentes nacionales. Prueba términos en español más específicos (población, región o institución peruana) y revisa ALICIA y RENATI en la pestaña Fuentes." });
  if (scope.intl < 3) tips.push({ icon: "🌐", text: "Hay pocos antecedentes internacionales. Busca también en inglés: el Profe te sugiere los términos traducidos abajo." });
  if (years.length && lastFive / years.length < 0.3) tips.push({ icon: "🕒", text: "La mayoría de documentos tiene más de 5 años. Muchas universidades piden antecedentes de los últimos 5 años: usa el filtro de años." });
  if (methods[0]) tips.push({ icon: "🧪", text: `El diseño más usado en este tema es «${methods[0].label}». Te sirve como referencia para justificar tu metodología.` });
  if (!methods.some(m => /Revisión sistemática/.test(m.label))) tips.push({ icon: "🔎", text: "No apareció ninguna revisión sistemática: podría ser un vacío de conocimiento o una oportunidad para un estado del arte." });
  if (related[0]) tips.push({ icon: "🧩", text: `El concepto «${related[0].term}» aparece en ${related[0].count} documentos. Considéralo como variable, dimensión o palabra clave.` });
  const preprints = results.filter(d => d.trust === "revisar").length;
  if (preprints > total * 0.25) tips.push({ icon: "⚠️", text: `${preprints} documentos necesitan verificación (preprints o sin revista). Prioriza los de confianza alta para tu marco teórico.` });

  // 7. Preguntas de investigación y búsquedas sugeridas.
  const main = query.trim();
  const c1 = related[0]?.term, c2 = related[1]?.term;
  const questions = [
    c1 && `¿Cuál es la relación entre ${main} y ${c1} en el contexto peruano?`,
    c2 && `¿Qué factores asociados a ${c2} influyen en ${main}?`,
    `¿Cómo ha evolucionado la investigación sobre ${main} en Latinoamérica en los últimos cinco años?`,
    methods[0] && `¿Qué resultados se obtendrían al estudiar ${main} con un diseño distinto a «${methods[0].label.toLowerCase()}»?`
  ].filter(Boolean);
  const nextSearches = [
    ...related.slice(0, 3).map(r => `${main} ${r.term}`),
    `${main} Perú`,
    `${main} revisión sistemática`
  ];

  // 8. Avance hacia la meta de antecedentes (lo guardado por el usuario).
  const savedPe = saved.filter(d => d.scope === "pe").length;
  const savedIntl = saved.filter(d => d.scope !== "pe").length;
  const savedRecent = saved.filter(d => d.year && d.year >= currentYear - (goals.years - 1)).length;
  const progress = {
    nacionales: { done: savedPe, goal: goals.national },
    internacionales: { done: savedIntl, goal: goals.international },
    recientes: { done: savedRecent, goal: goals.national + goals.international, label: `de los últimos ${goals.years} años` }
  };

  return { total, related, authors, classics, recent, methods, scope, byYear, tips, questions, nextSearches, progress };
}

/** Traducciones rápidas para buscar en inglés (diccionario breve de términos académicos frecuentes). */
const DICT = { anemia: "anemia", gestantes: "pregnant women", niños: "children", "niños menores": "young children", adolescentes: "adolescents", estudiantes: "students", docentes: "teachers", rendimiento: "performance", "rendimiento académico": "academic performance", aprendizaje: "learning", educación: "education", salud: "health", "salud mental": "mental health", ansiedad: "anxiety", depresión: "depression", estrés: "stress", pobreza: "poverty", desnutrición: "malnutrition", obesidad: "obesity", calidad: "quality", servicio: "service", satisfacción: "satisfaction", gestión: "management", empresa: "firm", empresas: "companies", productividad: "productivity", innovación: "innovation", tecnología: "technology", inteligencia: "intelligence", "inteligencia artificial": "artificial intelligence", violencia: "violence", mujer: "women", mujeres: "women", agua: "water", contaminación: "pollution", "cambio climático": "climate change", agricultura: "agriculture", minería: "mining", turismo: "tourism", liderazgo: "leadership", motivación: "motivation", desempeño: "performance", "desempeño laboral": "job performance", clima: "climate", "clima organizacional": "organizational climate", comunicación: "communication", corrupción: "corruption", derecho: "law", política: "policy", "políticas públicas": "public policy", ciudadanía: "citizenship", seguridad: "security", alimentaria: "food", lectura: "reading", comprensión: "comprehension", "comprensión lectora": "reading comprehension", matemática: "mathematics", virtual: "online", "educación virtual": "online education", pandemia: "pandemic", vacunación: "vaccination", adultos: "adults", "adultos mayores": "older adults", rural: "rural", urbano: "urban", factores: "factors", asociados: "associated", prevalencia: "prevalence", riesgo: "risk", eficacia: "efficacy", impacto: "impact", efecto: "effect", evaluación: "assessment", diagnóstico: "diagnosis", tratamiento: "treatment", hierro: "iron", lactancia: "breastfeeding", nutrición: "nutrition", infantil: "child", trabajo: "work", trabajadores: "workers", ventas: "sales", marketing: "marketing", finanzas: "finance", contabilidad: "accounting", tributaria: "tax", construcción: "construction", ingeniería: "engineering", sostenibilidad: "sustainability", ambiental: "environmental", residuos: "waste", sólidos: "solid", energía: "energy", logística: "logistics", "cadena de suministro": "supply chain", inventarios: "inventory", procesos: "processes", mejora: "improvement", "mejora continua": "continuous improvement" };

export function translateTerms(terms) {
  return terms.map(term => {
    const key = term.toLowerCase();
    if (DICT[key]) return DICT[key];
    const words = key.split(/\s+/).map(w => DICT[w] || w);
    return words.join(" ");
  }).filter((t, i, list) => t && list.indexOf(t) === i);
}

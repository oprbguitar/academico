import { openalex, openalexPeru, crossref, semanticScholar, doaj, europePmc, pubmed, arxiv, zenodo, datacite } from "./international.js";
import { alicia, laReferencia } from "./latam.js";

/** Orden = orden en que se muestran en el radar de fuentes. */
export const SOURCES = [alicia, openalexPeru, laReferencia, openalex, crossref, semanticScholar, doaj, europePmc, pubmed, arxiv, zenodo, datacite];

export const DEFAULT_SOURCES = SOURCES.filter(source => source.defaultOn).map(source => source.id);

export const sourceById = id => SOURCES.find(source => source.id === id);

/**
 * Directorio de fuentes confiables que no tienen API pública:
 * se abren en una pestaña nueva con la búsqueda ya escrita.
 */
export const DIRECTORY = [
  { group: "Perú", items: [
    { name: "ALICIA · CONCYTEC", what: "Repositorio nacional de ciencia y tecnología", url: q => `https://alicia.concytec.gob.pe/vufind/Search/Results?lookfor=${q}&type=AllFields` },
    { name: "RENATI · SUNEDU", what: "Registro nacional de trabajos de investigación (tesis)", url: () => "https://renati.sunedu.gob.pe/" },
    { name: "SciELO Perú", what: "Revistas científicas peruanas arbitradas", url: q => `https://search.scielo.org/?q=${q}&lang=es&filter%5Bin%5D%5B%5D=per` },
    { name: "INEI", what: "Estadísticas oficiales e informes técnicos", url: q => `https://www.google.com/search?q=${q}+site%3Ainei.gob.pe` },
    { name: "BCRP", what: "Estudios económicos y series estadísticas", url: q => `https://www.google.com/search?q=${q}+site%3Abcrp.gob.pe` },
    { name: "Estado peruano (gob.pe)", what: "Normas, informes y documentos oficiales", url: q => `https://www.google.com/search?q=${q}+site%3Agob.pe+filetype%3Apdf` },
    { name: "Repositorio PUCP", what: "Tesis y publicaciones de la PUCP", url: q => `https://www.google.com/search?q=${q}+site%3Atesis.pucp.edu.pe+OR+site%3Arepositorio.pucp.edu.pe` },
    { name: "Cybertesis UNMSM", what: "Tesis de San Marcos", url: q => `https://www.google.com/search?q=${q}+site%3Acybertesis.unmsm.edu.pe` }
  ] },
  { group: "Latinoamérica", items: [
    { name: "La Referencia", what: "Red de repositorios de 12 países", url: q => `https://buscador.lareferencia.info/Search/Results?lookfor=${q}&type=AllFields` },
    { name: "SciELO", what: "Biblioteca científica de Iberoamérica", url: q => `https://search.scielo.org/?q=${q}&lang=es` },
    { name: "Redalyc", what: "Revistas científicas de acceso abierto", url: q => `https://www.redalyc.org/busquedaArticuloFiltros.oa?q=${q}` },
    { name: "Dialnet", what: "Hemeroteca académica hispana", url: q => `https://dialnet.unirioja.es/buscar/documentos?querysDismax.DOCUMENTAL_TODO=${q}` },
    { name: "CEPAL", what: "Informes de la Comisión Económica para América Latina", url: q => `https://repositorio.cepal.org/discover?query=${q}` },
    { name: "BID", what: "Publicaciones del Banco Interamericano de Desarrollo", url: q => `https://publications.iadb.org/es/search?keys=${q}` }
  ] },
  { group: "Internacional", items: [
    { name: "Google Académico", what: "Buscador transversal de literatura académica", url: q => `https://scholar.google.com/scholar?q=${q}&hl=es` },
    { name: "BASE (Bielefeld)", what: "Más de 400 millones de documentos de repositorios", url: q => `https://www.base-search.net/Search/Results?lookfor=${q}` },
    { name: "CORE", what: "Agregador mundial de artículos en acceso abierto", url: q => `https://core.ac.uk/search?q=${q}` },
    { name: "PubMed", what: "Medicina y ciencias de la salud", url: q => `https://pubmed.ncbi.nlm.nih.gov/?term=${q}` },
    { name: "ERIC", what: "Investigación en educación", url: q => `https://eric.ed.gov/?q=${q}` },
    { name: "Banco Mundial", what: "Documentos e informes de desarrollo", url: q => `https://documents.worldbank.org/en/publication/documents-reports/documentlist?qterm=${q}` },
    { name: "OMS · IRIS", what: "Repositorio institucional de la OMS", url: q => `https://iris.who.int/discover?query=${q}` }
  ] }
];

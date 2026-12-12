// Repositorios y bases académicas internacionales, todos gratuitos y sin clave obligatoria.
import { fetchJson, fetchText, makeDoc, mapType, yearOf } from "./base.js";

const LIMIT = 25;

function openAlexAbstract(index) {
  if (!index) return "";
  const words = [];
  Object.entries(index).forEach(([word, positions]) => positions.forEach(position => { words[position] = word; }));
  return words.filter(Boolean).join(" ");
}

function openAlexDoc(item, source) {
  const authorships = item.authorships || [];
  return makeDoc({
    id: `openalex:${item.id}`,
    source,
    title: item.display_name || item.title,
    abstract: openAlexAbstract(item.abstract_inverted_index),
    authors: authorships.map(entry => entry.author?.display_name),
    institutions: authorships.flatMap(entry => (entry.institutions || []).map(inst => inst.display_name)),
    countries: [...new Set(authorships.flatMap(entry => entry.countries || []))],
    date: item.publication_date,
    year: item.publication_year,
    type: item.type === "dissertation" ? "thesis" : mapType(item.type),
    language: item.language,
    venue: item.primary_location?.source?.display_name,
    publisher: item.primary_location?.source?.host_organization_name,
    doi: item.doi,
    url: item.primary_location?.landing_page_url || item.doi || item.id,
    pdfUrl: item.best_oa_location?.pdf_url || "",
    openAccess: item.open_access?.is_oa,
    citations: item.cited_by_count,
    keywords: [...(item.keywords || []).map(k => k.display_name), ...(item.topics || []).slice(0, 3).map(t => t.display_name)]
  });
}

async function openAlexSearch(query, ctx, extraFilter, source) {
  const filters = [];
  if (ctx.from) filters.push(`from_publication_date:${ctx.from}-01-01`);
  if (ctx.to) filters.push(`to_publication_date:${ctx.to}-12-31`);
  if (extraFilter) filters.push(extraFilter);
  const params = new URLSearchParams({ search: query, "per-page": String(LIMIT) });
  if (filters.length) params.set("filter", filters.join(","));
  if (ctx.keys?.openalex) params.set("api_key", ctx.keys.openalex);
  const data = await fetchJson(`https://api.openalex.org/works?${params}`);
  return (data.results || []).map(item => openAlexDoc(item, source));
}

export const openalex = {
  id: "openalex", label: "OpenAlex", region: "intl", kind: "documents", defaultOn: true,
  description: "Índice abierto mundial de más de 250 millones de trabajos académicos (sucesor de Microsoft Academic).",
  homepage: "https://openalex.org",
  search: (query, ctx) => openAlexSearch(query, ctx, "", "OpenAlex")
};

export const openalexPeru = {
  id: "openalex-pe", label: "OpenAlex · Perú", region: "pe", kind: "documents", defaultOn: true,
  description: "Trabajos con al menos un autor afiliado a una institución peruana.",
  homepage: "https://openalex.org",
  search: (query, ctx) => openAlexSearch(query, ctx, "institutions.country_code:PE", "OpenAlex · Perú")
};

export const crossref = {
  id: "crossref", label: "Crossref", region: "intl", kind: "documents", defaultOn: true,
  description: "Registro oficial de DOI de revistas, libros y congresos de todo el mundo.",
  homepage: "https://www.crossref.org",
  async search(query, ctx) {
    const params = new URLSearchParams({ "query.bibliographic": query, rows: String(LIMIT), select: "DOI,title,author,issued,URL,container-title,publisher,type,abstract,is-referenced-by-count,link,subject" });
    const dates = [];
    if (ctx.from) dates.push(`from-pub-date:${ctx.from}`);
    if (ctx.to) dates.push(`until-pub-date:${ctx.to}`);
    if (dates.length) params.set("filter", dates.join(","));
    const data = await fetchJson(`https://api.crossref.org/works?${params}`);
    return (data.message?.items || []).map(item => makeDoc({
      id: `crossref:${item.DOI}`,
      source: "Crossref",
      title: item.title?.[0],
      abstract: item.abstract,
      authors: (item.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ") || a.name),
      date: (item.issued?.["date-parts"]?.[0] || []).join("-"),
      year: item.issued?.["date-parts"]?.[0]?.[0],
      type: item.type === "posted-content" ? "preprint" : mapType(item.type),
      language: item.language,
      venue: item["container-title"]?.[0],
      publisher: item.publisher,
      doi: item.DOI,
      url: item.URL,
      pdfUrl: (item.link || []).find(link => link["content-type"] === "application/pdf")?.URL || "",
      citations: item["is-referenced-by-count"],
      keywords: item.subject
    }));
  }
};

export const semanticScholar = {
  id: "semantic-scholar", label: "Semantic Scholar", region: "intl", kind: "documents", defaultOn: true,
  description: "Buscador académico del Allen Institute for AI con más de 200 millones de artículos.",
  homepage: "https://www.semanticscholar.org",
  async search(query, ctx) {
    const fields = "title,abstract,authors,year,publicationDate,venue,publicationTypes,openAccessPdf,citationCount,externalIds,url,fieldsOfStudy";
    const params = new URLSearchParams({ query, limit: String(LIMIT), fields });
    if (ctx.from || ctx.to) params.set("year", `${ctx.from || ""}-${ctx.to || ""}`);
    const data = await fetchJson(`https://api.semanticscholar.org/graph/v1/paper/search?${params}`);
    return (data.data || []).map(item => makeDoc({
      id: `s2:${item.paperId}`,
      source: "Semantic Scholar",
      title: item.title,
      abstract: item.abstract,
      authors: (item.authors || []).map(a => a.name),
      date: item.publicationDate,
      year: item.year,
      type: item.publicationTypes?.includes("Review") ? "review" : item.publicationTypes?.includes("Conference") ? "conference" : item.externalIds?.ArXiv && !item.venue ? "preprint" : "article",
      venue: item.venue,
      doi: item.externalIds?.DOI,
      url: item.url,
      pdfUrl: item.openAccessPdf?.url || "",
      citations: item.citationCount,
      keywords: item.fieldsOfStudy
    }));
  }
};

export const doaj = {
  id: "doaj", label: "DOAJ", region: "intl", kind: "documents", defaultOn: true,
  description: "Directorio de revistas de acceso abierto con revisión por pares verificada.",
  homepage: "https://doaj.org",
  async search(query) {
    const data = await fetchJson(`https://doaj.org/api/search/articles/${encodeURIComponent(query)}?pageSize=${LIMIT}`);
    return (data.results || []).map(entry => {
      const item = entry.bibjson || {};
      const link = (item.link || []).find(candidate => candidate.type === "fulltext")?.url || "";
      return makeDoc({
        id: `doaj:${entry.id}`,
        source: "DOAJ",
        title: item.title,
        abstract: item.abstract,
        authors: (item.author || []).map(a => a.name),
        year: Number(item.year) || null,
        type: "article",
        language: item.journal?.language?.[0],
        venue: item.journal?.title,
        publisher: item.journal?.publisher,
        countries: item.journal?.country ? [item.journal.country] : [],
        doi: (item.identifier || []).find(id => id.type?.toLowerCase() === "doi")?.id,
        url: link,
        openAccess: true,
        keywords: item.keywords
      });
    });
  }
};

export const europePmc = {
  id: "europe-pmc", label: "Europe PMC", region: "intl", kind: "documents", defaultOn: true,
  description: "Literatura biomédica y de ciencias de la vida (incluye PubMed y PMC).",
  homepage: "https://europepmc.org",
  async search(query, ctx) {
    let q = query;
    if (ctx.from || ctx.to) q += ` AND PUB_YEAR:[${ctx.from || 1900} TO ${ctx.to || 2100}]`;
    const data = await fetchJson(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=${LIMIT}&resultType=core`, { timeout: 25000 });
    return (data.resultList?.result || []).map(item => makeDoc({
      id: `epmc:${item.source}:${item.id}`,
      source: "Europe PMC",
      title: item.title,
      abstract: item.abstractText,
      authors: (item.authorList?.author || []).map(a => a.fullName || [a.firstName, a.lastName].filter(Boolean).join(" ")),
      institutions: (item.authorList?.author || []).flatMap(a => (a.authorAffiliationDetailsList?.authorAffiliation || []).map(x => x.affiliation)).slice(0, 3),
      date: item.firstPublicationDate,
      year: Number(item.pubYear) || null,
      type: item.source === "PPR" ? "preprint" : (item.pubTypeList?.pubType || []).some(t => /review/i.test(t)) ? "review" : "article",
      language: item.language,
      venue: item.journalInfo?.journal?.title || item.bookOrReportDetails?.publisher,
      doi: item.doi,
      url: item.doi ? `https://doi.org/${item.doi}` : `https://europepmc.org/article/${item.source}/${item.id}`,
      pdfUrl: (item.fullTextUrlList?.fullTextUrl || []).find(link => link.documentStyle === "pdf" && link.availabilityCode === "OA")?.url || "",
      openAccess: item.isOpenAccess === "Y",
      citations: item.citedByCount,
      keywords: item.keywordList?.keyword
    }));
  }
};

export const pubmed = {
  id: "pubmed", label: "PubMed", region: "intl", kind: "documents", defaultOn: false,
  description: "Base de la Biblioteca Nacional de Medicina de EE. UU. (salud y medicina).",
  homepage: "https://pubmed.ncbi.nlm.nih.gov",
  async search(query, ctx) {
    let term = query;
    if (ctx.from || ctx.to) term += ` AND (${ctx.from || 1900}:${ctx.to || 3000}[dp])`;
    const ids = (await fetchJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${LIMIT}&term=${encodeURIComponent(term)}`)).esearchresult?.idlist || [];
    if (!ids.length) return [];
    const summary = await fetchJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`);
    return ids.map(id => {
      const item = summary.result?.[id] || {};
      return makeDoc({
        id: `pubmed:${id}`,
        source: "PubMed",
        title: item.title,
        authors: (item.authors || []).map(a => a.name),
        date: item.sortpubdate?.slice(0, 10).replace(/\//g, "-"),
        year: yearOf(item.pubdate),
        type: (item.pubtype || []).some(t => /review/i.test(t)) ? "review" : "article",
        venue: item.fulljournalname || item.source,
        doi: (item.articleids || []).find(x => x.idtype === "doi")?.value,
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`
      });
    });
  }
};

export const arxiv = {
  id: "arxiv", label: "arXiv", region: "intl", kind: "documents", defaultOn: false,
  description: "Preprints de física, matemática, computación, economía y estadística (sin revisión por pares).",
  homepage: "https://arxiv.org",
  async search(query) {
    const xmlText = await fetchText(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${LIMIT}`);
    const xml = new DOMParser().parseFromString(xmlText, "application/xml");
    return [...xml.querySelectorAll("entry")].map(entry => {
      const url = entry.querySelector("id")?.textContent || "";
      const id = url.split("/abs/")[1] || url;
      return makeDoc({
        id: `arxiv:${id}`,
        source: "arXiv",
        title: entry.querySelector("title")?.textContent,
        abstract: entry.querySelector("summary")?.textContent,
        authors: [...entry.querySelectorAll("author name")].map(node => node.textContent),
        date: entry.querySelector("published")?.textContent?.slice(0, 10),
        type: "preprint",
        doi: [...entry.children].find(node => node.localName === "doi")?.textContent,
        url,
        pdfUrl: url.replace("/abs/", "/pdf/"),
        openAccess: true
      });
    });
  }
};

export const zenodo = {
  id: "zenodo", label: "Zenodo (CERN)", region: "intl", kind: "documents", defaultOn: false,
  description: "Repositorio abierto del CERN: artículos, tesis, datos, software y presentaciones con DOI.",
  homepage: "https://zenodo.org",
  async search(query) {
    const data = await fetchJson(`https://zenodo.org/api/records?q=${encodeURIComponent(query)}&size=${LIMIT}&sort=bestmatch`);
    return (data.hits?.hits || []).map(item => {
      const meta = item.metadata || {};
      const rtype = meta.resource_type?.subtype || meta.resource_type?.type || "";
      return makeDoc({
        id: `zenodo:${item.id}`,
        source: "Zenodo",
        title: meta.title,
        abstract: meta.description,
        authors: (meta.creators || []).map(c => c.name),
        institutions: (meta.creators || []).map(c => c.affiliation).filter(Boolean),
        date: meta.publication_date,
        type: mapType(rtype === "publication" ? "article" : rtype),
        language: meta.language,
        venue: meta.journal?.title,
        doi: item.doi,
        url: item.links?.self_html || `https://zenodo.org/records/${item.id}`,
        openAccess: meta.access_right === "open",
        keywords: meta.keywords
      });
    });
  }
};

export const datacite = {
  id: "datacite", label: "DataCite", region: "intl", kind: "documents", defaultOn: false,
  description: "Conjuntos de datos y otros resultados de investigación con DOI.",
  homepage: "https://datacite.org",
  async search(query) {
    const data = await fetchJson(`https://api.datacite.org/dois?query=${encodeURIComponent(query)}&page[size]=${LIMIT}`);
    return (data.data || []).map(entry => {
      const item = entry.attributes || {};
      return makeDoc({
        id: `datacite:${entry.id}`,
        source: "DataCite",
        title: item.titles?.[0]?.title,
        abstract: item.descriptions?.find(d => d.descriptionType === "Abstract")?.description,
        authors: (item.creators || []).map(c => c.name),
        year: item.publicationYear,
        type: mapType(item.types?.resourceTypeGeneral || "dataset"),
        publisher: typeof item.publisher === "string" ? item.publisher : item.publisher?.name,
        doi: item.doi,
        url: item.url,
        keywords: (item.subjects || []).map(s => s.subject)
      });
    });
  }
};


// Proyectos de investigación, datos e imágenes con licencia abierta.
import { fetchJson, clean, yearOf } from "./base.js";

const val = node => (node && typeof node === "object" ? node.$ : node) ?? "";
const list = node => (Array.isArray(node) ? node : node ? [node] : []);

/** Proyectos financiados (OpenAIRE: Comisión Europea, NSF, ANID, Wellcome, etc.). */
export async function searchProjects(query) {
  const data = await fetchJson(`https://api.openaire.eu/search/projects?keywords=${encodeURIComponent(query)}&format=json&size=20`, { timeout: 20000 });
  return list(data.response?.results?.result).map(result => {
    const project = result.metadata?.["oaf:entity"]?.["oaf:project"] || {};
    const funding = list(project.fundingtree)[0]?.funder || {};
    const orgs = list(project.rel).filter(rel => rel.to?.["@class"] === "hasParticipant" || rel.legalname).map(rel => val(rel.legalname)).filter(Boolean);
    return {
      id: `openaire:${val(result.header?.["dri:objIdentifier"])}`,
      kind: "project",
      source: "OpenAIRE",
      title: clean(val(project.title)),
      acronym: val(project.acronym),
      code: val(project.code),
      summary: clean(val(project.summary)).slice(0, 900),
      start: val(project.startdate),
      end: val(project.enddate),
      funder: [val(funding.name), val(funding.jurisdiction)].filter(Boolean).join(" · ") || val(project.collectedfrom?.["@name"]),
      organizations: [...new Set(orgs)].slice(0, 4),
      keywords: String(val(project.keywords)).split(/[;,]/).map(s => s.trim()).filter(Boolean).slice(0, 8),
      url: val(project.websiteurl) || `https://explore.openaire.eu/search/project?projectId=${encodeURIComponent(val(result.header?.["dri:objIdentifier"]))}`
    };
  }).filter(project => project.title);
}

/** Conjuntos de datos y software académico con DOI (Zenodo). */
export async function searchDatasets(query) {
  const data = await fetchJson(`https://zenodo.org/api/records?q=${encodeURIComponent(query)}&size=20&type=dataset`);
  return (data.hits?.hits || []).map(item => ({
    id: `zenodo:${item.id}`,
    kind: "dataset",
    source: "Zenodo",
    title: clean(item.metadata?.title),
    summary: clean(item.metadata?.description).slice(0, 600),
    authors: (item.metadata?.creators || []).map(c => c.name).slice(0, 4),
    year: yearOf(item.metadata?.publication_date),
    doi: item.doi,
    license: item.metadata?.license?.id || "",
    url: item.links?.self_html || `https://zenodo.org/records/${item.id}`
  }));
}

/** Imágenes con licencia abierta: Openverse (Creative Commons) y Wikimedia Commons. */
export async function searchImages(query) {
  const [openverse, commons] = await Promise.allSettled([
    fetchJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=24&mature=false`),
    fetchJson(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=24&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=360&format=json&origin=*`)
  ]);
  const images = [];
  if (openverse.status === "fulfilled") {
    (openverse.value.results || []).forEach(item => images.push({
      id: `openverse:${item.id}`,
      source: "Openverse",
      title: clean(item.title) || "Imagen",
      thumb: item.thumbnail || item.url,
      full: item.url,
      page: item.foreign_landing_url,
      creator: item.creator || "Autor no indicado",
      license: `${String(item.license || "").toUpperCase()} ${item.license_version || ""}`.trim(),
      licenseUrl: item.license_url
    }));
  }
  if (commons.status === "fulfilled") {
    Object.values(commons.value.query?.pages || {}).forEach(page => {
      const info = page.imageinfo?.[0];
      if (!info || !/\.(jpe?g|png|svg|gif|webp|tiff?)$/i.test(page.title)) return;
      const meta = info.extmetadata || {};
      images.push({
        id: `commons:${page.pageid}`,
        source: "Wikimedia Commons",
        title: clean(page.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "")),
        thumb: info.thumburl || info.url,
        full: info.url,
        page: info.descriptionurl,
        creator: clean(meta.Artist?.value) || "Autor no indicado",
        license: clean(meta.LicenseShortName?.value) || "Ver licencia",
        licenseUrl: meta.LicenseUrl?.value || info.descriptionurl
      });
    });
  }
  const errors = [openverse, commons].filter(r => r.status === "rejected").map(r => r.reason?.message);
  if (!images.length && errors.length === 2) throw new Error(errors[0]);
  return images;
}

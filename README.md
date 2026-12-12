<div align="center">

<img src="icons/icon128.png" alt="Academic Finder IA" width="96">

# Academic Finder IA · tu profe de antecedentes

**Pega o selecciona un texto y encuentra antecedentes académicos confiables del Perú y del mundo,
con un «Profe» que te sugiere temas, métodos y preguntas de investigación.**

Extensión de Chrome (panel lateral) + demo web en GitHub Pages · sin servidor propio · gratis

[**Probar la demo web**](https://oprbguitar.github.io/academico/) · [**Descargar la extensión**](dist/academic-finder-ia-extension.zip) · [Instalación](#instalación) · [Cómo funciona](#cómo-funciona)

</div>

---

## ✨ Qué hace

| Necesitas… | Academic Finder IA… |
|---|---|
| Buscar antecedentes a partir de un párrafo de tu tesis | Detecta **palabras clave y frases** del texto y busca en **8–12 repositorios** a la vez |
| Leer lo que estás viendo en Chrome | Lee la **página actual**, la **selección**, un **Google Doc**, o texto de un **PDF** (clic derecho → «🦉 Buscar antecedentes») |
| Separar nacionales e internacionales | Cada documento lleva su ámbito: **🦙 Perú**, **🌎 Latinoamérica** o **🌐 Internacional**, y explica por qué |
| Saber si la fuente es confiable | Nivel **🟢 alto / 🟡 medio / 🟠 verificar**, con las razones. **No muestra prensa ni blogs** |
| Filtrar sin volver a buscar | Filtro instantáneo por palabra o `"frase exacta"`, tipo (tesis, artículos…), años, confianza, fuente y acceso abierto |
| Un asesor al costado | **El Profe** sugiere temas relacionados, próximas búsquedas, preguntas de investigación, métodos usados, clásicos, novedades y vacíos |
| IA gratuita (opcional) | IA integrada de **Chrome (Gemini Nano)**, **Ollama** local, o **Groq / Gemini / OpenRouter** con clave gratis. Solo puede citar las fuentes encontradas |
| Armar la sección de antecedentes | ⭐ guarda documentos, mide tu **meta** (p. ej. 5 nacionales + 5 internacionales de los últimos 5 años), copia **APA 7** y **párrafos redactados** |
| Exportar | APA, BibTeX, RIS (Zotero/Mendeley) y Excel (CSV) |
| Imágenes y proyectos | Imágenes con licencia abierta (Openverse, Wikimedia Commons) con atribución, y proyectos financiados (OpenAIRE) y datos (Zenodo) |

## 🔌 Fuentes conectadas

| Ámbito | Repositorio | Qué aporta |
|---|---|---|
| 🦙 Perú | **ALICIA (CONCYTEC)** | Repositorio nacional: tesis de pregrado, maestría y doctorado, artículos e informes de universidades peruanas |
| 🦙 Perú | **OpenAlex · Perú** | Producción con autores afiliados a instituciones peruanas |
| 🌎 Latinoamérica | **La Referencia** | Red de repositorios de 12 países |
| 🌐 Internacional | **OpenAlex**, **Crossref**, **Semantic Scholar**, **DOAJ**, **Europe PMC** | Artículos con DOI, revistas arbitradas, biomedicina |
| 🌐 Opcionales | **PubMed**, **arXiv**, **Zenodo**, **DataCite** | Activables en la pestaña Fuentes |

Además, un **directorio de fuentes confiables** sin API (RENATI, SciELO Perú, INEI, BCRP, gob.pe, repositorios PUCP y UNMSM, Redalyc, Dialnet, CEPAL, BID, Google Académico, BASE, CORE, ERIC, Banco Mundial, OMS) se abre con tu búsqueda ya escrita.

## 🧭 Cómo funciona

```
Texto (pegado, página, selección, Google Doc o PDF)
   │  extracción local de palabras clave y frases (sin enviar tu texto a nadie)
   ▼
Consulta editable ──► 8–12 repositorios en paralelo (los resultados aparecen a medida que llegan)
   ▼
Deduplicación por DOI/título · descarte de prensa y blogs · ámbito Perú/Latam/Intl · nivel de confianza
   ▼
Resultados con filtros instantáneos ──► ⭐ Mis antecedentes ──► APA / BibTeX / RIS / CSV
   ▼
🦉 Profe: análisis por reglas (siempre) + IA gratuita opcional (solo cita las fuentes encontradas)
```

## Instalación

1. Descarga [`dist/academic-finder-ia-extension.zip`](dist/academic-finder-ia-extension.zip) y descomprímelo.
2. Abre `chrome://extensions` y activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta descomprimida.
4. Fija la extensión y haz clic en su ícono (o `Alt+Shift+A`): se abre en el **panel lateral**.

**Uso rápido:** pega tu texto → **✨ Analizar y buscar antecedentes** → revisa resultados → ⭐ guarda → copia tus antecedentes.
En un PDF o cualquier web: selecciona texto → clic derecho → **🦉 Buscar antecedentes de «…»**.

### IA gratuita (opcional)

En **⚙️ Ajustes** elige un proveedor:

- **IA integrada de Chrome (Gemini Nano):** gratis y local; Chrome 138+ en equipos compatibles.
- **Ollama:** instala [Ollama](https://ollama.com), ejecuta `ollama pull llama3.2` y permite el origen de la extensión:
  ```powershell
  setx OLLAMA_ORIGINS "chrome-extension://*"
  ```
  (reinicia Ollama después).
- **Groq**, **Google Gemini** u **OpenRouter** (`:free`): crea una clave gratuita y pégala. Las claves se guardan solo en tu navegador.

## Comparación con la versión anterior (v1.0 de este repositorio)

| Función | v1.0 | v3.0 |
|---|---|---|
| Fuentes | OpenAlex, Crossref, DOAJ, Europe PMC, arXiv, Semantic Scholar | + **ALICIA (CONCYTEC)**, **OpenAlex · Perú**, **La Referencia**, PubMed, Zenodo, DataCite |
| Entrada | Palabra clave; captura de página | **Texto libre → palabras clave y frases automáticas**, selección, Google Docs, menú contextual en PDF |
| Ámbito nacional / internacional | No | **Sí**, con explicación |
| Confiabilidad | Puntaje genérico | **Niveles con razones** y exclusión de prensa/blogs |
| Filtro en resultados | Por orden y cantidad | **Palabra / frase exacta**, tipo, años, confianza, fuente, acceso abierto |
| Tutor | Resumen IA por documento (APIs de pago o gratis) | **Profe por reglas siempre disponible** + IA gratuita (Chrome, Ollama, Groq, Gemini, OpenRouter) con citas obligatorias a las fuentes encontradas |
| Antecedentes | Guardar y exportar | **Metas nacionales/internacionales**, ficha (objetivo, método, resultados, conclusión), párrafo redactado, APA 7, BibTeX, RIS, CSV |
| Imágenes y proyectos | No | **Sí** (Openverse, Wikimedia Commons, OpenAIRE, Zenodo) |
| Código | Un archivo de 1 000 líneas | Módulos ES separados (conectores, núcleo, tutor, vistas) y pruebas |
| «Clave de creador» / premium | Sí (demo) | Eliminado: todo es gratuito |

## Estructura

```
manifest.json            Extensión Chrome MV3 (panel lateral, menú contextual)
index.html               Demo web (GitHub Pages)
sidepanel.html           Interfaz de la extensión
src/app.js               Controlador: estado, eventos y flujo
src/store.js             Persistencia local
src/capture.js           Lectura de página, selección y Google Docs
src/background.js        Menú contextual y panel lateral
src/core/keywords.js     Extracción local de palabras clave y frases
src/core/trust.js        Tipo, ámbito (Perú/Latam/Intl) y confianza
src/core/search.js       Orquestación, deduplicación, puntaje y filtros
src/core/cite.js         APA 7, BibTeX, RIS, CSV y ficha de antecedente
src/connectors/*.js      Conectores a repositorios, imágenes y proyectos
src/tutor/offline.js     Profe por reglas
src/tutor/ai.js          Profe con IA gratuita
src/ui/*.js              Vistas
tests/core.test.mjs      Pruebas del núcleo (node tests/core.test.mjs)
```

## Privacidad y límites honestos

- Tu texto se analiza **en tu navegador**. A los repositorios solo se envía la consulta de búsqueda.
- No hay servidor propio ni cuentas. Todo se guarda en `chrome.storage` / `localStorage`.
- La **ficha de antecedente** se arma con reglas a partir del resumen: revisa siempre el documento completo.
- En la **demo web** algunas fuentes (Semantic Scholar, OpenAIRE, arXiv) bloquean el acceso desde páginas web (CORS); en la extensión funcionan.
- OpenAlex y Semantic Scholar tienen límites de uso gratuitos; si se alcanzan, el resto de fuentes sigue funcionando.
- No se evaden muros de pago, CAPTCHA ni inicios de sesión.

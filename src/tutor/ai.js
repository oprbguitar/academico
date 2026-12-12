// "Profe IA": conecta con modelos gratuitos. Ninguno es obligatorio.
//  - chrome: IA integrada de Chrome (Gemini Nano), local, sin clave ni costo.
//  - ollama: modelo local en tu PC (llama3.2, qwen2.5, gemma3…).
//  - groq / gemini / openrouter: nivel gratuito con clave personal.
import { apa } from "../core/cite.js";

export const PROVIDERS = {
  none: { label: "Sin IA (Profe por reglas)", free: true, needsKey: false, help: "El Profe analiza los metadatos sin enviar nada a terceros." },
  chrome: { label: "IA integrada de Chrome (Gemini Nano)", free: true, needsKey: false, help: "Gratis y local. Requiere Chrome 138+ en un equipo compatible; la primera vez descarga el modelo." },
  ollama: { label: "Ollama (IA local en tu PC)", free: true, needsKey: false, defaultModel: "llama3.2", help: "Instala Ollama, ejecuta «ollama pull llama3.2» y permite la extensión con la variable OLLAMA_ORIGINS=chrome-extension://*." },
  groq: { label: "Groq (gratis con clave)", free: true, needsKey: true, defaultModel: "llama-3.3-70b-versatile", keyUrl: "https://console.groq.com/keys", help: "Crea una clave gratuita en console.groq.com. Muy rápido." },
  gemini: { label: "Google Gemini (gratis con clave)", free: true, needsKey: true, defaultModel: "gemini-2.5-flash", keyUrl: "https://aistudio.google.com/apikey", help: "Clave gratuita en Google AI Studio (con límites diarios)." },
  openrouter: { label: "OpenRouter (modelos :free)", free: true, needsKey: true, defaultModel: "meta-llama/llama-3.3-70b-instruct:free", keyUrl: "https://openrouter.ai/keys", help: "Usa modelos terminados en «:free» sin costo." }
};

const SYSTEM = `Eres «el Profe», un asesor de tesis universitario peruano, cercano y riguroso.
Respondes SIEMPRE en español, claro y ordenado, con viñetas breves.
Reglas estrictas:
- Solo puedes mencionar documentos de la LISTA DE FUENTES, citándolos como [n].
- Nunca inventes autores, años, revistas, DOI ni datos.
- Si algo no está en las fuentes, dilo y sugiere cómo buscarlo.
- Distingue antecedentes nacionales (Perú) e internacionales.`;

export function buildContext(results, limit = 12) {
  return results.slice(0, limit).map((doc, index) => {
    const abstract = doc.abstract ? ` Resumen: ${doc.abstract.slice(0, 420)}` : "";
    return `[${index + 1}] ${apa(doc)} (Ámbito: ${doc.scope === "pe" ? "Perú" : doc.scope === "latam" ? "Latinoamérica" : "Internacional"}; tipo: ${doc.type}).${abstract}`;
  }).join("\n");
}

export const PROMPTS = {
  suggest: (topic, context) => `Tema o texto del estudiante: «${topic}»

LISTA DE FUENTES:
${context}

Como asesor, entrega:
1. **Temas relacionados** que vale la pena explorar (5 viñetas).
2. **Posibles preguntas de investigación** (3), una de ellas con enfoque peruano.
3. **Palabras clave** para seguir buscando: 5 en español y 5 en inglés.
4. **Antecedentes más útiles** de la lista ([n]) y por qué (nacionales e internacionales).
5. **Vacíos o debates** que se observan en la literatura.`,
  explain: (doc) => `Explica este documento a un estudiante de pregrado y prepara su ficha de antecedente.

DOCUMENTO:
${apa(doc)}
Resumen: ${doc.abstract || "(no disponible)"}

Entrega: **Idea central**, **Objetivo**, **Metodología** (tipo, diseño, muestra), **Resultados principales**, **Conclusión**, **Cómo usarlo en mi tesis** y **Limitaciones**. Si el resumen no trae un dato, escribe «no indicado en el resumen».`,
  chat: (question, topic, context) => `Tema del estudiante: «${topic}»

LISTA DE FUENTES:
${context}

Pregunta del estudiante: ${question}`
};

export async function chromeAiStatus() {
  try {
    const LM = globalThis.LanguageModel;
    if (!LM?.availability) return "unavailable";
    return await LM.availability({ expectedOutputs: [{ type: "text", languages: ["es"] }] });
  } catch {
    return "unavailable";
  }
}

export async function askAI(settings, prompt, { onChunk } = {}) {
  const provider = settings.provider;
  const model = settings.models?.[provider] || PROVIDERS[provider]?.defaultModel;
  const key = settings.keys?.[provider] || "";
  if (provider === "none") throw new Error("Elige un proveedor de IA en Ajustes.");
  if (PROVIDERS[provider]?.needsKey && !key) throw new Error(`Falta la clave de ${PROVIDERS[provider].label}. Agrégala en Ajustes.`);

  if (provider === "chrome") {
    const LM = globalThis.LanguageModel;
    if (!LM) throw new Error("Este Chrome no tiene la IA integrada (requiere Chrome 138+ y un equipo compatible).");
    const session = await LM.create({
      initialPrompts: [{ role: "system", content: SYSTEM }],
      expectedInputs: [{ type: "text", languages: ["es", "en"] }],
      expectedOutputs: [{ type: "text", languages: ["es"] }]
    });
    try {
      if (onChunk && session.promptStreaming) {
        let text = "";
        for await (const chunk of session.promptStreaming(prompt)) { text += chunk; onChunk(text); }
        return text;
      }
      return await session.prompt(prompt);
    } finally {
      session.destroy?.();
    }
  }

  const messages = [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }];
  if (provider === "ollama") {
    const base = (settings.ollamaUrl || "http://localhost:11434").replace(/\/$/, "");
    const data = await post(`${base}/api/chat`, { model, messages, stream: false }, {});
    return data.message?.content || "";
  }
  if (provider === "gemini") {
    const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }]
    }, { "x-goog-api-key": key });
    return data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
  }
  const url = provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
  const data = await post(url, { model, messages, temperature: 0.4 }, { Authorization: `Bearer ${key}`, ...(provider === "openrouter" ? { "X-Title": "Academic Finder IA" } : {}) });
  return data.choices?.[0]?.message?.content || "";
}

async function post(url, body, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: controller.signal });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 401 || response.status === 403) throw new Error("La clave no es válida o no tiene permiso (o el origen no está permitido en Ollama).");
      if (response.status === 429) throw new Error("Se alcanzó el límite gratuito por ahora. Espera un minuto o cambia de proveedor.");
      throw new Error(`El proveedor respondió ${response.status}. ${detail.slice(0, 160)}`);
    }
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error("La IA tardó demasiado en responder.");
    if (error instanceof TypeError) throw new Error("No se pudo conectar con el proveedor de IA (¿está encendido Ollama o hay internet?).");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Markdown mínimo y seguro (negritas, viñetas, títulos, referencias [n]). */
export function miniMarkdown(text, escape) {
  return escape(text)
    .replace(/^### (.*)$/gm, "<h4>$1</h4>")
    .replace(/^## (.*)$/gm, "<h4>$1</h4>")
    .replace(/^# (.*)$/gm, "<h4>$1</h4>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^\s*[-*•] (.*)$/gm, "<li>$1</li>")
    .replace(/^\s*(\d+)\. (.*)$/gm, "<li><b>$1.</b> $2</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, block => `<ul>${block}</ul>`)
    .replace(/\[(\d{1,2})\]/g, '<button class="ref" data-act="goto-ref" data-n="$1">[$1]</button>')
    .replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>");
}

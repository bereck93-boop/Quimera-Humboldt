import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

function resolvePort(): number {
  const portFlagIdx = process.argv.findIndex((arg) => arg === "--port" || arg === "-p");
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  const eqPortArg = process.argv.find((arg) => arg.startsWith("--port="));
  if (eqPortArg) {
    const parsed = Number(eqPortArg.split("=")[1]);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT) || 3000;
}

const app = express();
const PORT = resolvePort();

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// =========================================================================
// Persistent Server-Side Storage & Real-Time SSE Sync
// =========================================================================
const DATA_DIR = path.join(process.cwd(), ".data");

const ALLOWED_COLLECTIONS = new Set([
  "recorridos",
  "habitaciones",
  "colaboradores",
  "contratistas",
  "extras",
  "radios",
  "vird_card",
  "candados",
  "toyota",
  "gasolina",
  "gasoil",
  "gestion_materiales",
  "planta_electrica",
  "dir_colaboradores",
  "dir_contratistas",
  "dir_extras",
  "dir_radios",
  "dir_virdcard",
  "dir_candados",
]);

function getCollectionFilePath(colName: string): string {
  return path.join(DATA_DIR, `${colName}.json`);
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonArray<T = any>(filePath: string): T[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return [];
  }
}

let writeQueue: Promise<void> = Promise.resolve();
function writeJsonArrayAtomic(filePath: string, data: any[]): Promise<void> {
  writeQueue = writeQueue
    .then(async () => {
      ensureDataDir();
      const tmpPath = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
      await fs.promises.writeFile(tmpPath, JSON.stringify(data), "utf8");
      await fs.promises.rename(tmpPath, filePath);
    })
    .catch((err) => {
      console.error(`Error writing ${filePath}:`, err);
    });
  return writeQueue;
}

const collectionStores: Record<string, any[]> = {};
for (const col of ALLOWED_COLLECTIONS) {
  collectionStores[col] = readJsonArray(getCollectionFilePath(col));
}

const sseClients = new Set<express.Response>();
const recorridosSseClients = new Set<express.Response>();

function broadcastEvent(payload: any) {
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch {
      sseClients.delete(client);
    }
  }
  if (payload.collection === "recorridos" || payload.type === "refresh") {
    for (const client of recorridosSseClients) {
      try {
        client.write(msg);
      } catch {
        recorridosSseClients.delete(client);
      }
    }
  }
}

function registerSseClient(req: express.Request, res: express.Response, set: Set<express.Response>) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  set.add(res);
  res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAlive);
      set.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(keepAlive);
    set.delete(res);
  });
}

app.get("/api/events", (req, res) => {
  registerSseClient(req, res, sseClients);
});

app.get("/api/recorridos/events", (req, res) => {
  registerSseClient(req, res, recorridosSseClients);
});

async function upsertCollectionRecord(col: string, body: any) {
  const id = String(body.id || `${col.slice(0, 3)}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const timestamp = typeof body.timestamp === "number" ? body.timestamp : Date.now();
  const record = {
    ...body,
    id,
    timestamp,
  };

  const store = collectionStores[col] || [];
  const existingIdx = store.findIndex((r) => r.id === id);
  if (existingIdx >= 0) {
    store[existingIdx] = { ...store[existingIdx], ...record };
  } else {
    store.unshift(record);
  }
  collectionStores[col] = store;

  await writeJsonArrayAtomic(getCollectionFilePath(col), store);
  broadcastEvent({ type: "upsert", collection: col, record });
  return record;
}

async function patchCollectionRecord(col: string, id: string, updates: any) {
  const store = collectionStores[col] || [];
  const idx = store.findIndex((r) => r.id === id);
  let resultRecord: any;
  if (idx === -1) {
    resultRecord = { ...updates, id, timestamp: updates.timestamp || Date.now() };
    store.unshift(resultRecord);
  } else {
    store[idx] = { ...store[idx], ...updates, id };
    resultRecord = store[idx];
  }
  collectionStores[col] = store;
  await writeJsonArrayAtomic(getCollectionFilePath(col), store);
  broadcastEvent({ type: "upsert", collection: col, record: resultRecord });
  return resultRecord;
}

async function deleteCollectionRecord(col: string, id: string) {
  collectionStores[col] = (collectionStores[col] || []).filter((r) => r.id !== id);
  await writeJsonArrayAtomic(getCollectionFilePath(col), collectionStores[col]);
  broadcastEvent({ type: "delete", collection: col, id });
}

async function clearCollection(col: string) {
  collectionStores[col] = [];
  await writeJsonArrayAtomic(getCollectionFilePath(col), []);
  broadcastEvent({ type: "clear", collection: col });
}

// Generic synced collection endpoints
app.get("/api/collections/:col", (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  const sorted = [...(collectionStores[col] || [])].sort(
    (a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0)
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({ records: sorted });
});

app.post("/api/collections/:col", async (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  try {
    const record = await upsertCollectionRecord(col, req.body || {});
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error guardando registro" });
  }
});

app.post("/api/collections/:col/sync", async (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  try {
    const incoming = Array.isArray(req.body?.records) ? req.body.records : [];
    const replace = Boolean(req.body?.replace);
    if (replace) {
      collectionStores[col] = incoming.filter((item: any) => item && item.id);
      await writeJsonArrayAtomic(getCollectionFilePath(col), collectionStores[col]);
      broadcastEvent({ type: "refresh", collection: col });
    } else {
      const store = collectionStores[col] || [];
      let changed = false;
      for (const item of incoming) {
        if (!item || !item.id) continue;
        if (!store.some((r) => r.id === item.id)) {
          store.push(item);
          changed = true;
        }
      }
      if (changed) {
        store.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
        collectionStores[col] = store;
        await writeJsonArrayAtomic(getCollectionFilePath(col), store);
        broadcastEvent({ type: "refresh", collection: col });
      }
    }
    res.json({ success: true, count: (collectionStores[col] || []).length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error syncing collection" });
  }
});

app.patch("/api/collections/:col/:id", async (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  try {
    const record = await patchCollectionRecord(col, id, req.body || {});
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error updating record" });
  }
});

app.delete("/api/collections/:col/:id", async (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  try {
    await deleteCollectionRecord(col, id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error deleting record" });
  }
});

app.delete("/api/collections/:col", async (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ success: false, error: "Colección no permitida" });
  }
  try {
    await clearCollection(col);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error clearing collection" });
  }
});

// Backward-compatible recorridos & dir_colaboradores endpoints
app.get("/api/recorridos", (_req, res) => {
  const sorted = [...(collectionStores["recorridos"] || [])].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  res.setHeader("Cache-Control", "no-store");
  res.json({ records: sorted });
});

app.post("/api/recorridos", async (req, res) => {
  try {
    const record = await upsertCollectionRecord("recorridos", req.body || {});
    res.json({ success: true, record });
  } catch (err: any) {
    console.error("POST /api/recorridos error:", err);
    res.status(500).json({ success: false, error: err?.message || "Error guardando recorrido" });
  }
});

app.post("/api/recorridos/sync", async (req, res) => {
  try {
    const incoming = Array.isArray(req.body?.records) ? req.body.records : [];
    const store = collectionStores["recorridos"] || [];
    let changed = false;
    for (const item of incoming) {
      if (!item || !item.id) continue;
      if (!store.some((r) => r.id === item.id)) {
        store.push(item);
        changed = true;
      }
    }
    if (changed) {
      store.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      collectionStores["recorridos"] = store;
      await writeJsonArrayAtomic(getCollectionFilePath("recorridos"), store);
      broadcastEvent({ type: "refresh", collection: "recorridos" });
    }
    res.json({ success: true, count: store.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error syncing recorridos" });
  }
});

app.patch("/api/recorridos/:id", async (req, res) => {
  try {
    const record = await patchCollectionRecord("recorridos", req.params.id, req.body || {});
    res.json({ success: true, record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error updating recorrido" });
  }
});

app.delete("/api/recorridos/:id", async (req, res) => {
  try {
    await deleteCollectionRecord("recorridos", req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error deleting recorrido" });
  }
});

app.delete("/api/recorridos", async (_req, res) => {
  try {
    await clearCollection("recorridos");
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error clearing recorridos" });
  }
});

app.get("/api/dir_colaboradores", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ items: collectionStores["dir_colaboradores"] || [] });
});

app.post("/api/dir_colaboradores/sync", async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length > 0) {
      collectionStores["dir_colaboradores"] = items;
      await writeJsonArrayAtomic(getCollectionFilePath("dir_colaboradores"), items);
      broadcastEvent({ type: "refresh", collection: "dir_colaboradores" });
    }
    res.json({ success: true, count: (collectionStores["dir_colaboradores"] || []).length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Error syncing colaboradores" });
  }
});

// Lazy Google Gen AI helper
let aiClient: GoogleGenAI | null = null;
function getAIClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured in server environment.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// Cooldown tracker if primary free-tier model hits daily quota (429 RESOURCE_EXHAUSTED)
let hydrogenQuotaCooldownUntil = 0;

function isQuotaExhaustedError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || "");
  return (
    status === 429 ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("\"code\":429") ||
    msg.toLowerCase().includes("quota exceeded")
  );
}

function formatGeminiErrorMessage(err: any, fallbackMsg: string): { statusCode: number; message: string } {
  const rawMsg = String(err?.message || "");
  if (isQuotaExhaustedError(err)) {
    return {
      statusCode: 429,
      message:
        "Se alcanzó el límite diario gratuito de solicitudes de lectura (429). Selecciona una clave API con facturación en Settings > Secrets o intenta más tarde.",
    };
  }
  if (rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("PERMISSION_DENIED") || err?.status === 403) {
    return {
      statusCode: 403,
      message: "La clave de API no es válida o no tiene permisos. Verifica Settings > Secrets.",
    };
  }
  if (rawMsg.includes("GEMINI_API_KEY is not configured")) {
    return {
      statusCode: 500,
      message: "La clave GEMINI_API_KEY no está configurada en el servidor.",
    };
  }
  const statusCode =
    typeof err?.status === "number" && err.status >= 400 && err.status < 600 ? err.status : 500;
  return {
    statusCode,
    message: rawMsg.startsWith("{") ? fallbackMsg : rawMsg || fallbackMsg,
  };
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  contents: any,
  config: Record<string, any>,
  preferFastLite = false
) {
  const useLiteFirst = preferFastLite || Date.now() < hydrogenQuotaCooldownUntil;
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = useLiteFirst
    ? [
        { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
      ]
    : [
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
        { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
      ];

  let lastError: any = null;
  for (let i = 0; i < attempts.length; i++) {
    const { model, thinkingLevel } = attempts[i];
    try {
      return await ai.models.generateContent({
        model,
        contents,
        config: {
          ...config,
          thinkingConfig: { thinkingLevel },
        },
      });
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || 0);
      if (model === "gemini-4-hydrogen" && isQuotaExhaustedError(err)) {
        hydrogenQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
        continue;
      }
      if (i < attempts.length - 1 && (isQuotaExhaustedError(err) || status >= 500 || status === 0)) {
        continue;
      }
      if (status >= 500 || status === 0) {
        await new Promise((r) => setTimeout(r, 200));
        try {
          return await ai.models.generateContent({
            model,
            contents,
            config: {
              ...config,
              thinkingConfig: { thinkingLevel },
            },
          });
        } catch (retryErr: any) {
          lastError = retryErr;
          if (model === "gemini-4-hydrogen" && isQuotaExhaustedError(retryErr)) {
            hydrogenQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
            continue;
          }
        }
      }
      throw lastError;
    }
  }
  throw lastError;
}

// Gemini endpoint for processing text or images (OCR, parsing badge/id, log analysis, generating structured response, and WhatsApp messages)
app.post("/api/gemini/analyze", async (req, res) => {
  try {
    const { prompt, imageBase64, mimeType, taskType } = req.body;
    const ai = getAIClient();

    const contents: any[] = [];

    if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:[a-zA-Z0-9\/\+]+;base64,/, "");
      contents.push({
        inlineData: {
          mimeType: mimeType || "image/jpeg",
          data: cleanBase64,
        },
      });
    }

    let systemInstruction = `Eres el asistente inteligente de seguridad integral y control de acceso.
Tu función es analizar información de accesos, credenciales, pases, cédulas, carnets, reportes de turnos, plantas eléctricas o materiales, y generar resúmenes precisos y estructurados.`;

    if (taskType === "extract_id") {
      systemInstruction += ` Extrae en formato JSON los campos: nombre, cedula, cargo, departamento, empresa. Si no se lee alguno, déjalo vacío. Devuelve SOLO JSON válido.`;
    } else if (taskType === "whatsapp_report") {
      systemInstruction += ` Genera un formato de mensaje de WhatsApp claro, profesional, con emojis de seguridad apropiados (🛡️, 📋, ✅, ⚠️, 🚨) listo para enviar a jefatura o grupos de operaciones.`;
    }

    contents.push(prompt || "Analiza los datos y genera el reporte correspondiente.");

    const response = await generateWithModelFallback(ai, contents, { systemInstruction });

    const text = response.text || "";
    res.json({ success: true, text });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    const { statusCode, message } = formatGeminiErrorMessage(error, "Error al procesar con el asistente.");
    res.status(statusCode).json({ success: false, error: message });
  }
});

// Dedicated endpoint for Venezuelan Cédula de Identidad OCR (fast transcription only)
app.post("/api/gemini/extract-cedula", async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return res.status(400).json({
        success: false,
        error: "No se recibió la imagen de la cédula para procesar.",
      });
    }

    const ai = getAIClient();
    const detectedMimeMatch = imageBase64.match(/^data:([a-zA-Z0-9\/\+]+);base64,/);
    const resolvedMimeType = mimeType || detectedMimeMatch?.[1] || "image/jpeg";
    const cleanBase64 = imageBase64.replace(/^data:[a-zA-Z0-9\/\+]+;base64,/, "");

    const promptText = `OCR Cédula Venezolana:
- apellidos: texto impreso tras APELLIDOS (sin etiqueta, firma, director ni fechas).
- nombres: texto impreso tras NOMBRES (sin etiqueta, firma, director ni fechas).
- numeroCedula: 6-9 dígitos del número principal V/E bajo CEDULA DE IDENTIDAD (sin letras, puntos ni fechas).
- orientacionGrados: 0, 90, 180 o 270 (rotación horaria de la cédula).
- valido: true si lees nombre o cédula.`;

    const response = await generateWithModelFallback(
      ai,
      {
        parts: [
          {
            inlineData: {
              mimeType: resolvedMimeType,
              data: cleanBase64,
            },
          },
          { text: promptText },
        ],
      },
      {
        systemInstruction:
          "OCR exacto de Cédulas Venezolanas. Devuelve solo texto real impreso (apellidos, nombres, numeroCedula en dígitos) y orientacionGrados.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            valido: { type: Type.BOOLEAN },
            apellidos: { type: Type.STRING },
            nombres: { type: Type.STRING },
            numeroCedula: { type: Type.STRING },
            orientacionGrados: { type: Type.INTEGER },
          },
          required: ["valido", "apellidos", "nombres", "numeroCedula", "orientacionGrados"],
        },
      },
      true
    );

    const rawText = (response.text ?? "{}")
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(rawText || "{}");

    const cleanLabel = (val: string) =>
      val
        .replace(
          /\b(APELLIDOS|APELLIDO|NOMBRES|NOMBRE|FIRMA\s+DEL\s+TITULAR|FIRMA\s+TITULAR|DIRECTOR|GUSTAVO\s+VIZCA[IÍ]NO|CEDULA\s+DE\s+IDENTIDAD|REPUBLICA\s+BOLIVARIANA\s+DE\s+VENEZUELA|SAIME|VENEZOLAN[OA]|SOLTER[OA]|CASAD[OA]|VIUD[OA]|DIVORCIAD[OA])\b\s*:?\s*/gi,
          " "
        )
        .replace(/^[:\-\.\s]+|[:\-\.\s]+$/g, "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");

    const nombres = cleanLabel(String(parsed.nombres || ""));
    const apellidos = cleanLabel(String(parsed.apellidos || ""));
    const nombreCompleto =
      nombres && apellidos
        ? `${nombres} ${apellidos}`.replace(/\s+/g, " ").trim()
        : nombres || apellidos;

    const rawDigits = String(parsed.numeroCedula || "").replace(/\D/g, "").slice(0, 9);
    const cedula = rawDigits.length >= 5 ? rawDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";

    const rawAngle = Number(parsed.orientacionGrados);
    const orientacionGrados: 0 | 90 | 180 | 270 =
      rawAngle === 90 || rawAngle === 180 || rawAngle === 270 ? rawAngle : 0;

    const hasUsefulData = Boolean(nombreCompleto || cedula);
    const isValido =
      hasUsefulData && (Boolean(parsed.valido) || (Boolean(nombreCompleto) && rawDigits.length >= 6));

    res.json({
      success: true,
      data: {
        valido: isValido,
        nombres,
        apellidos,
        nombreCompleto,
        cedula,
        orientacionGrados,
        motivoError: isValido ? "" : "No se logró leer con claridad la cédula en la imagen.",
      },
    });
  } catch (error: any) {
    console.error("Gemini extract-cedula error:", error);
    const { statusCode, message } = formatGeminiErrorMessage(
      error,
      "No se pudo transcribir la imagen de la cédula."
    );
    res.status(statusCode).json({
      success: false,
      error: message,
    });
  }
});

// Vite middleware in dev or static serving in prod
function setupApp() {
  const distPath = path.join(process.cwd(), "dist");
  const entryScript = typeof process.argv[1] === "string" ? process.argv[1] : "";
  const isBundledServer = entryScript.endsWith("server.cjs");
  const isProduction = process.env.NODE_ENV === "production" || isBundledServer;

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === "true";
    let viteMiddlewares: express.RequestHandler | null = null;

    const viteReady = (async () => {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : undefined,
          ws: disableHmr ? false : undefined,
        },
        appType: "spa",
      });
      viteMiddlewares = vite.middlewares;
    })().catch((err) => {
      console.error("Failed to initialize Vite:", err);
      process.exit(1);
    });

    app.use(async (req, res, next) => {
      await viteReady;
      if (viteMiddlewares) {
        return viteMiddlewares(req, res, next);
      }
      next();
    });
  } else {
    const staticDistPath = fs.existsSync(path.join(distPath, "index.html"))
      ? distPath
      : entryScript
      ? path.dirname(path.resolve(entryScript))
      : distPath;

    app.use(express.static(staticDistPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(staticDistPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Control de Acceso server running on http://0.0.0.0:${PORT}`);
  });

  server.on("error", (err: any) => {
    console.error("Server error:", err);
    if (err?.code === "EADDRINUSE") {
      process.exit(1);
    }
  });

  process.on("SIGTERM", () => {
    server.close(() => process.exit(0));
  });
}

setupApp();

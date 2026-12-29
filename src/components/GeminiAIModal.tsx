import React, { useState } from "react";
import { Bot, Sparkles, Send, MessageCircle, FileSpreadsheet, X, Loader2, Upload, Check, AlertCircle } from "lucide-react";
import { showAppToast } from "./SuccessToast";

interface GeminiAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRecords: any[];
  moduleName: string;
  onPopulateRecord?: (data: any) => void;
}

export const GeminiAIModal: React.FC<GeminiAIModalProps> = ({
  isOpen,
  onClose,
  currentRecords,
  moduleName,
  onPopulateRecord,
}) => {
  const [prompt, setPrompt] = useState("");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<string>("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setImagePreview(result);
      setImageBase64(result);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (taskType: "general" | "extract_id" | "whatsapp_report" = "general") => {
    setLoading(true);
    setStatusMessage(null);
    try {
      let customPrompt = prompt;
      if (taskType === "whatsapp_report") {
        const summaryData = JSON.stringify(currentRecords.slice(0, 30));
        customPrompt = `Genera un reporte ejecutivo de novedades y accesos para el módulo "${moduleName}".
Aquí tienes los últimos registros en formato JSON:
${summaryData}

${prompt ? `Instrucción adicional del usuario: ${prompt}` : ""}`;
      } else if (taskType === "extract_id") {
        customPrompt = `Extrae de la imagen o texto los datos de la persona/material (nombre y apellido, cédula, cargo, departamento, empresa) para llenar un registro en el módulo ${moduleName}.`;
      }

      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: customPrompt,
          imageBase64: imageBase64,
          taskType: taskType,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setAiResponse(data.text);
        // If it was extract_id and returned json, we can autofill
        if (taskType === "extract_id" && onPopulateRecord) {
          try {
            const cleanJson = data.text.replace(/```json/g, "").replace(/```/g, "").trim();
            const parsed = JSON.parse(cleanJson);
            onPopulateRecord(parsed);
            setStatusMessage("¡Datos extraídos y formulario cargado con éxito!");
          } catch (e) {
            // Not pure json, just leave as text
          }
        }
      } else {
        setAiResponse(`Error: ${data.error || "No se pudo procesar la solicitud"}`);
      }
    } catch (err: any) {
      setAiResponse(`Error de conexión: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSendWhatsApp = () => {
    if (!aiResponse) {
      showAppToast({
        title: "ACCIÓN NO PERMITIDA",
        message: "Genera primero una respuesta o reporte con Gemini antes de compartirlo por WhatsApp.",
        moduleLabel: "ASISTENTE IA",
        type: "error",
      });
      return;
    }
    const cleanPhone = whatsappPhone.replace(/[^0-9]/g, "");
    const encodedText = encodeURIComponent(aiResponse);
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodedText}`
      : `https://wa.me/?text=${encodedText}`;
    window.open(url, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
      <div
        id="modal-gemini-ai"
        className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-black"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gray-300merald-950/70 text-emerald-400 border border-emerald-800/60">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-black flex items-center gap-2">
                Asistente de IA Gemini 2.5 Flash
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-gray-300merald-950/80 text-emerald-300 border border-emerald-800/60">
                  Control de Acceso
                </span>
              </h2>
              <p className="text-xs text-black">
                OCR de Cédulas/Pases, Análisis de Novedades y Envío a WhatsApp
              </p>
            </div>
          </div>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {statusMessage && (
            <div className="p-3 bg-gray-300merald-950/50 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Prompt input and shortcuts */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-black">
              Instrucción o Consulta para Gemini
            </label>
            <div className="flex gap-2">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ej: Genera el resumen del turno para WhatsApp, o analiza los egresos de hoy..."
                rows={2}
                className="w-full bg-gray-300 border border-gray-400 rounded-xl p-3 text-xs text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-slate-500"
              />
            </div>

            {/* Shortcut Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => handleAnalyze("whatsapp_report")}
                disabled={loading}
                className="px-3.5 py-1.5 bg-gray-300merald-950/60 hover:bg-gray-300merald-900/60 text-emerald-300 rounded-lg text-xs font-semibold border border-emerald-800/60 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Generar Reporte de Turno ({moduleName})
              </button>

              <button
                onClick={() => handleAnalyze("general")}
                disabled={loading || (!prompt && !imageBase64)}
                className="px-3.5 py-1.5 bg-gray-100lue-600 hover:bg-gray-300lue-700 disabled:opacity-50 text-black rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Analizar con Gemini
              </button>
            </div>
          </div>

          {/* Image Upload for OCR / Carnet recognition */}
          <div className="p-4 bg-gray-200 border border-gray-300 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-black flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-black" />
                Subir Imagen / Carnet / Cédula / Pase para OCR
              </span>
              {imagePreview && (
                <button
                  onClick={() => {
                    setImagePreview(null);
                    setImageBase64(null);
                  }}
                  className="text-[11px] text-red-600 hover:underline cursor-pointer font-medium"
                >
                  Quitar imagen
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                id="file-gemini-upload"
                className="text-xs text-black file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#252830] file:text-black hover:file:bg-[#2f333d] file:border file:border-gray-400/40 cursor-pointer"
              />

              {imagePreview && (
                <button
                  onClick={() => handleAnalyze("extract_id")}
                  disabled={loading}
                  className="px-3 py-1.5 bg-gray-100lue-600 hover:bg-gray-300lue-700 text-black rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Bot className="w-3 h-3" />
                  Escanear Carnet y Autocompletar
                </button>
              )}
            </div>

            {imagePreview && (
              <div className="mt-2 max-h-32 overflow-hidden rounded-lg border border-gray-400 inline-block bg-black p-1">
                <img src={imagePreview} alt="Preview" className="h-32 object-contain" />
              </div>
            )}
          </div>

          {/* Gemini AI Output Display */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-black">
                Respuesta y Reporte Generado por Gemini:
              </label>
              {aiResponse && (
                <button
                  onClick={() => navigator.clipboard.writeText(aiResponse)}
                  className="text-[11px] text-black hover:text-black font-medium cursor-pointer"
                >
                  Copiar texto
                </button>
              )}
            </div>

            <div className="w-full min-h-[140px] max-h-[220px] overflow-y-auto bg-gray-300 border border-gray-300 rounded-xl p-3.5 text-xs text-gray-100 whitespace-pre-wrap font-mono select-text">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-28 text-black gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                  <span>Gemini 2.5 Flash está procesando la información...</span>
                </div>
              ) : aiResponse ? (
                aiResponse
              ) : (
                <span className="text-gray-900 italic">
                  Aquí aparecerá el texto o reporte estructurado por Gemini.
                </span>
              )}
            </div>
          </div>

          {/* WhatsApp Direct Integration */}
          <div className="p-4 bg-gray-200 border border-emerald-800/40 rounded-xl space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-400">
              <MessageCircle className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold">Enviar Reporte a WhatsApp (wa.me)</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 items-center">
              <input
                type="text"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="Número telefónico (ej: 584120000000) o dejar en blanco"
                className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3 py-2 text-xs text-slate-800 font-semibold placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                id="btn-whatsapp-send"
                onClick={handleSendWhatsApp}
                disabled={!aiResponse}
                className={`w-full sm:w-auto shrink-0 px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                  aiResponse
                    ? "bg-[#25D366] hover:bg-[#20ba59] text-gray-950 shadow-xs cursor-pointer"
                    : "bg-[#1c1d22] hover:bg-[#252830] text-white cursor-not-allowed opacity-60 border border-gray-400/40"
                }`}
              >
                <MessageCircle className="w-4 h-4 fill-current" />
                Abrir en WhatsApp
              </button>
            </div>
            <p className="text-[10px] text-black">
              Abre WhatsApp con el mensaje ya redactado por Gemini listo para ser despachado.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-gray-300 flex justify-end bg-gray-200">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white border border-gray-400/40 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-red-500" />
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  X,
  Camera,
  RotateCcw,
  AlertTriangle,
  Upload,
  Flashlight,
  FlashlightOff,
  FileScan,
  Check,
  Loader2,
} from "lucide-react";
import {
  getVideoTrackFromStream,
  setTrackTorch,
  turnOffTrackTorchQuietly,
} from "../utils/cameraTorch";
import { digitalizeDocumentImage } from "../utils/documentScanUtils";
import { showAppToast } from "./SuccessToast";

interface DocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
}

const MAX_DOC_DATA_URL_CHARS = 520_000;

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = "Escanear y Digitalizar Documento",
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const guideBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [rawCapturedUrl, setRawCapturedUrl] = useState<string | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      const track = getVideoTrackFromStream(streamRef.current);
      turnOffTrackTorchQuietly(track);
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (facing: "environment" | "user") => {
      setCameraError(null);
      stopCamera();
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Tu navegador o dispositivo no soporta acceso a la cámara.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 2560 },
            height: { ideal: 1920 },
          },
          audio: false,
        });

        // Enable continuous autofocus when the camera supports it
        const track = getVideoTrackFromStream(stream);
        if (track && typeof track.applyConstraints === "function") {
          try {
            const caps = typeof track.getCapabilities === "function"
              ? (track.getCapabilities() as any)
              : null;
            if (caps?.focusMode?.includes?.("continuous")) {
              await track.applyConstraints({
                advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
              });
            }
          } catch {
            // Ignore devices that reject advanced focus constraints
          }
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        console.error("Document scanner camera error:", err);
        setCameraError(
          "No se pudo acceder a la cámara. Permite el acceso o carga una imagen del documento."
        );
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setRawCapturedUrl(null);
      setProcessedUrl(null);
      setCameraError(null);
      setIsProcessing(false);
      return;
    }
    if (!rawCapturedUrl) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode, rawCapturedUrl, startCamera, stopCamera]);

  // Digitalize at highest crisp resolution that fits reliably in storage
  useEffect(() => {
    if (!rawCapturedUrl) return;
    let cancelled = false;
    setIsProcessing(true);

    const run = async () => {
      try {
        let out = await digitalizeDocumentImage(rawCapturedUrl, "bw", 0, 1800, 0.9);
        if (out.length > MAX_DOC_DATA_URL_CHARS) {
          out = await digitalizeDocumentImage(rawCapturedUrl, "bw", 0, 1600, 0.84);
        }
        if (out.length > MAX_DOC_DATA_URL_CHARS) {
          out = await digitalizeDocumentImage(rawCapturedUrl, "bw", 0, 1400, 0.78);
        }
        if (!cancelled) setProcessedUrl(out);
      } catch (err) {
        console.error("Error digitalizing document:", err);
        if (!cancelled) setProcessedUrl(rawCapturedUrl);
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [rawCapturedUrl]);

  const handleCapture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setIsCapturing(true);
    try {
      const rw = video.videoWidth || 1920;
      const rh = video.videoHeight || 1080;

      let sx = 0;
      let sy = 0;
      let sw = rw;
      let sh = rh;

      const vpEl = viewportRef.current;
      const gdEl = guideBoxRef.current;
      if (vpEl && gdEl && rw > 0 && rh > 0) {
        const vpRect = vpEl.getBoundingClientRect();
        const gdRect = gdEl.getBoundingClientRect();
        if (vpRect.width > 20 && vpRect.height > 20 && gdRect.width > 20 && gdRect.height > 20) {
          const scale = Math.max(vpRect.width / rw, vpRect.height / rh);
          const dispW = rw * scale;
          const dispH = rh * scale;
          const offsetX = (vpRect.width - dispW) / 2;
          const offsetY = (vpRect.height - dispH) / 2;

          const gx = gdRect.left - vpRect.left;
          const gy = gdRect.top - vpRect.top;
          const padX = gdRect.width * 0.03;
          const padY = gdRect.height * 0.03;

          const candSx = Math.max(0, Math.floor((gx - padX - offsetX) / scale));
          const candSy = Math.max(0, Math.floor((gy - padY - offsetY) / scale));
          const candEx = Math.min(rw, Math.ceil((gx + gdRect.width + padX - offsetX) / scale));
          const candEy = Math.min(rh, Math.ceil((gy + gdRect.height + padY - offsetY) / scale));
          if (candEx - candSx >= 80 && candEy - candSy >= 80) {
            sx = candSx;
            sy = candSy;
            sw = candEx - candSx;
            sh = candEy - candSy;
          }
        }
      }

      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No se pudo inicializar el contexto de imagen.");
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
      const rawDataUrl = canvas.toDataURL("image/jpeg", 0.96);

      stopCamera();
      setRawCapturedUrl(rawDataUrl);
    } catch (err) {
      console.error("Error capturing document:", err);
      setCameraError("Error al capturar el documento.");
    } finally {
      setIsCapturing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;
      stopCamera();
      setRawCapturedUrl(dataUrl);
    };
    reader.onerror = () => {
      setCameraError("Error al leer el archivo seleccionado.");
    };
    reader.readAsDataURL(file);
  };

  const handleToggleTorch = async () => {
    const track = getVideoTrackFromStream(streamRef.current);
    const nextState = !torchOn;
    const ok = await setTrackTorch(track, nextState);
    if (ok) {
      setTorchOn(nextState);
    } else {
      setTorchOn(false);
      showAppToast({
        title: "LÁMPARA NO DISPONIBLE",
        message: "Esta cámara o navegador no permite controlar la linterna.",
        moduleLabel: "ESCÁNER",
        type: "warning",
      });
    }
  };

  const handleConfirmDocument = () => {
    const finalSource = processedUrl || rawCapturedUrl;
    if (!finalSource) return;
    stopCamera();
    onCapture(finalSource);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-70 bg-black/85 flex items-center justify-center p-3 md:p-6 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-lg max-h-[94vh] overflow-hidden shadow-2xl flex flex-col text-gray-900">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1] shrink-0">
          <div className="flex items-center gap-2">
            <FileScan className="w-5 h-5 text-cyan-700" />
            <h3 className="text-sm font-black text-gray-900 uppercase tracking-wide">{title}</h3>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 md:p-5 flex-1 overflow-y-auto flex flex-col items-center justify-center space-y-3.5">
          {!rawCapturedUrl ? (
            <>
              <div
                ref={viewportRef}
                className="relative w-full h-[52vh] max-h-[420px] min-h-[280px] bg-black rounded-2xl overflow-hidden shadow-inner border-2 border-gray-900 flex items-center justify-center"
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />

                {/* Document Alignment Guide Overlay */}
                {!cameraError && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-5">
                    <div
                      ref={guideBoxRef}
                      className="relative w-[84%] h-[88%] max-w-[330px] border-2 border-cyan-400/80 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                    >
                      <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-cyan-300 rounded-tl-lg" />
                      <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-cyan-300 rounded-tr-lg" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-cyan-300 rounded-bl-lg" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-cyan-300 rounded-br-lg" />
                      <div className="absolute bottom-2 inset-x-0 flex justify-center">
                        <span className="bg-black/70 text-cyan-200 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-md border border-cyan-400/40 tracking-wide">
                          Encuadra el documento
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Torch Toggle */}
                {!cameraError && (
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    className={`absolute top-3 left-3 p-2.5 rounded-xl backdrop-blur-md transition-all cursor-pointer shadow-md flex items-center gap-1.5 text-xs font-bold border ${
                      torchOn
                        ? "bg-yellow-400 hover:bg-yellow-300 text-black border-yellow-200 shadow-[0_0_16px_rgba(250,204,21,0.6)]"
                        : "bg-black/60 hover:bg-black text-white border-white/20"
                    }`}
                    title={torchOn ? "Apagar lámpara" : "Encender lámpara"}
                  >
                    {torchOn ? (
                      <Flashlight className="w-4 h-4 stroke-[2.5]" />
                    ) : (
                      <FlashlightOff className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">{torchOn ? "Lámpara ON" : "Lámpara"}</span>
                  </button>
                )}

                {/* Switch Camera */}
                <button
                  type="button"
                  onClick={() => {
                    setTorchOn(false);
                    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
                  }}
                  className="absolute top-3 right-3 p-2.5 rounded-xl bg-black/60 hover:bg-black text-white backdrop-blur-md transition-all cursor-pointer shadow-md flex items-center gap-1.5 text-xs font-bold border border-white/20"
                  title="Cambiar cámara"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="hidden sm:inline">Girar</span>
                </button>
              </div>

              {cameraError && (
                <div className="w-full bg-red-100 border border-red-400 text-red-900 px-3.5 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  <span className="flex-1 leading-snug">{cameraError}</span>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 bg-black hover:bg-gray-900 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all active:scale-98 border border-gray-800"
              >
                <Upload className="w-4 h-4 text-cyan-400 stroke-[2.2]" />
                <span>Cargar Documento desde Dispositivo</span>
              </button>
            </>
          ) : (
            <>
              <div className="relative w-full h-[54vh] max-h-[430px] min-h-[260px] bg-gray-900 rounded-2xl overflow-hidden border-2 border-gray-800 flex items-center justify-center p-2">
                {isProcessing && (
                  <div className="absolute inset-0 z-10 bg-black/60 flex flex-col items-center justify-center gap-2 text-white">
                    <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
                    <span className="text-xs font-bold uppercase tracking-wide">
                      Digitalizando documento...
                    </span>
                  </div>
                )}
                {processedUrl && (
                  <img
                    src={processedUrl}
                    alt="Documento escaneado y digitalizado"
                    className="max-w-full max-h-full object-contain rounded-lg shadow-lg bg-white"
                  />
                )}
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  setRawCapturedUrl(null);
                  setProcessedUrl(null);
                }}
                className="w-full py-2.5 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-900 border border-gray-400 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
                <span>Repetir Foto</span>
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-gray-300 flex items-center justify-between bg-[#cbd5e1] shrink-0">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs cursor-pointer transition-all shadow-xs"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cancelar</span>
          </button>

          {!rawCapturedUrl ? (
            <button
              type="button"
              disabled={isCapturing || !!cameraError}
              onClick={handleCapture}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg transition-all ${
                isCapturing || !!cameraError
                  ? "bg-gray-400 text-gray-700 cursor-not-allowed"
                  : "bg-black hover:bg-gray-900 text-white cursor-pointer active:scale-95"
              }`}
            >
              <FileScan className="w-4 h-4 text-cyan-400 stroke-[2.2]" />
              <span>Capturar Documento</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isProcessing || !processedUrl}
              onClick={handleConfirmDocument}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-lg disabled:opacity-40 disabled:pointer-events-none"
            >
              <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
              <span>Guardar Documento</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

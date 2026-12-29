import React, { useRef, useState, useEffect, useCallback } from "react";
import { X, Camera, RotateCcw, AlertTriangle, Upload, Flashlight, FlashlightOff } from "lucide-react";
import { compressImageDataUrl } from "../utils/photoCollageUtils";
import {
  getVideoTrackFromStream,
  setTrackTorch,
  turnOffTrackTorchQuietly,
} from "../utils/cameraTorch";
import { showAppToast } from "./SuccessToast";

interface RecorridosCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
}

export const RecorridosCameraModal: React.FC<RecorridosCameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = "Tomar Fotografía con Cámara",
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isCapturing, setIsCapturing] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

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

  const startCamera = useCallback(async (facing: "environment" | "user") => {
    setCameraError(null);
    stopCamera();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Tu navegador o dispositivo no soporta acceso a la cámara.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.error("Camera access error:", err);
      setCameraError(
        "No se pudo acceder a la cámara. Por favor, asegúrate de permitir el acceso a la cámara en tu navegador."
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    if (isOpen) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode, startCamera, stopCamera]);

  const handleCapture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setIsCapturing(true);
    try {
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("No se pudo inicializar el contexto de imagen.");
      }

      ctx.drawImage(video, 0, 0, width, height);
      const rawDataUrl = canvas.toDataURL("image/jpeg", 0.85);
      const dataUrl = await compressImageDataUrl(rawDataUrl, 1024, 0.72);

      stopCamera();
      onCapture(dataUrl);
      onClose();
    } catch (err: any) {
      console.error("Error capturing photo:", err);
      setCameraError("Error al capturar la fotografía.");
    } finally {
      setIsCapturing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";
    setIsProcessingFile(true);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const rawDataUrl = event.target?.result as string;
      if (!rawDataUrl) {
        setIsProcessingFile(false);
        return;
      }

      const compressedDataUrl = await compressImageDataUrl(rawDataUrl, 1024, 0.72);
      stopCamera();
      onCapture(compressedDataUrl);
      onClose();
      setIsProcessingFile(false);
    };
    reader.onerror = () => {
      setIsProcessingFile(false);
      setCameraError("Error al leer el archivo de imagen seleccionado.");
    };
    reader.readAsDataURL(file);
  };

  const toggleCameraFacing = () => {
    const nextFacing = facingMode === "environment" ? "user" : "environment";
    setTorchOn(false);
    setFacingMode(nextFacing);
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
        moduleLabel: "CÁMARA",
        type: "warning",
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-70 bg-black/85 flex items-center justify-center p-3 md:p-6 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col text-gray-900">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-gray-900" />
            <h3 className="text-sm font-black text-gray-900 uppercase tracking-wide">{title}</h3>
          </div>
        </div>

        {/* Video Preview Body */}
        <div className="p-4 md:p-6 flex flex-col items-center justify-center space-y-4">
          <div className="relative w-full h-80 sm:h-96 bg-black rounded-2xl overflow-hidden shadow-inner border-2 border-gray-900 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Torch / Flashlight Toggle Button */}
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

            {/* Switch Camera Button (if multiple cameras) */}
            <button
              type="button"
              onClick={toggleCameraFacing}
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

          {/* Hidden File Input for uploading from computer */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Button matching the red-framed reference image (image_eeaf51dc.png) in the position marked by the green box */}
          <button
            type="button"
            disabled={isProcessingFile}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 bg-black hover:bg-gray-900 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all active:scale-98 border border-gray-800"
          >
            <Upload className="w-4 h-4 text-cyan-400 stroke-[2.2]" />
            <span>{isProcessingFile ? "Procesando Imagen..." : "Cargar Imagen desde Ordenador"}</span>
          </button>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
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

          <button
            type="button"
            disabled={isCapturing || !!cameraError}
            onClick={handleCapture}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-bold shadow-lg transition-all ${
              isCapturing || !!cameraError
                ? "bg-gray-400 text-gray-700 cursor-not-allowed"
                : "bg-black hover:bg-gray-900 text-white cursor-pointer active:scale-95"
            }`}
          >
            <Camera className="w-5 h-5 text-cyan-400 stroke-[2.2]" />
            <span>Tomar Fotografía</span>
          </button>
        </div>
      </div>
    </div>
  );
};

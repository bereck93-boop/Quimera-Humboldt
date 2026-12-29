import React, { useRef, useState, useEffect } from "react";
import { X, QrCode, AlertTriangle, Flashlight, FlashlightOff } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { showAppToast } from "./SuccessToast";
import {
  getVideoTrackFromContainer,
  setTrackTorch,
  turnOffTrackTorchQuietly,
} from "../utils/cameraTorch";

interface CameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanQR?: (decodedText: string) => void;
  title?: string;
  simulationData?: string;
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  isOpen,
  onClose,
  onScanQR,
  title = "Escanear Código QR",
  simulationData,
}) => {
  const [qrError, setQrError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const qrHtml5Ref = useRef<Html5Qrcode | null>(null);

  // Start QR scanner automatically using the rear camera
  useEffect(() => {
    if (isOpen) {
      startScanner();
    }
    return () => {
      stopScanner();
    };
  }, [isOpen]);

  const startScanner = async () => {
    setQrError(null);
    try {
      setTimeout(async () => {
        try {
          if (!qrHtml5Ref.current) {
            qrHtml5Ref.current = new Html5Qrcode("recorridos-qr-scanner-container");
          }
          const html5QrCode = qrHtml5Ref.current;
          if (html5QrCode.isScanning) {
            await html5QrCode.stop().catch(() => {});
          }

          let cameraConfig: any = { facingMode: "environment" };
          try {
            const cameras = await Html5Qrcode.getCameras();
            if (cameras && cameras.length > 0) {
              const rearCam = cameras.find(
                (c) =>
                  /back|rear|trasera|posterior|environment|extern/i.test(c.label) ||
                  /back/i.test(c.id)
              );
              if (rearCam) {
                cameraConfig = rearCam.id;
              }
            }
          } catch (e) {
            cameraConfig = { facingMode: "environment" };
          }

          await html5QrCode.start(
            cameraConfig,
            {
              fps: 10,
            },
            (decodedText) => {
              if (onScanQR) {
                onScanQR(decodedText);
              }
            },
            () => {}
          );
        } catch (err: any) {
          console.warn("Error starting scanner:", err);
          setQrError("No se pudo acceder a la cámara. Verifica los permisos.");
        }
      }, 300);
    } catch (err: any) {
      console.warn("Scanner initialization failed:", err);
      setQrError("Error al inicializar la cámara.");
    }
  };

  const stopScanner = async () => {
    turnOffTrackTorchQuietly(getVideoTrackFromContainer("recorridos-qr-scanner-container"));
    setTorchOn(false);
    if (qrHtml5Ref.current) {
      try {
        if (qrHtml5Ref.current.isScanning) {
          await qrHtml5Ref.current.stop();
        }
      } catch (e) {
        // ignore
      }
    }
  };

  const handleToggleTorch = async () => {
    const track = getVideoTrackFromContainer("recorridos-qr-scanner-container");
    const nextState = !torchOn;
    const ok = await setTrackTorch(track, nextState);
    if (ok) {
      setTorchOn(nextState);
    } else {
      setTorchOn(false);
      showAppToast({
        title: "LÁMPARA NO DISPONIBLE",
        message: "Esta cámara o navegador no permite controlar la linterna.",
        moduleLabel: "ESCÁNER QR",
        type: "warning",
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in">
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col text-gray-900">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-gray-900" />
            <h3 className="text-sm font-black text-gray-900 uppercase tracking-wide">{title}</h3>
          </div>
        </div>

        {/* Content Body: Full-Width/Height Scanner Area */}
        <div className="flex-1 p-4 sm:p-5 flex flex-col items-center justify-center space-y-4">
          <div className="relative w-full h-80 sm:h-96 md:h-[420px] bg-black rounded-2xl overflow-hidden shadow-inner border-2 border-[#1c1d22]">
            <div id="recorridos-qr-scanner-container" className="w-full h-full flex items-center justify-center overflow-hidden" />
            <div className="absolute inset-3 pointer-events-none rounded-2xl border-2 border-dashed border-white/55 flex items-center justify-center">
              <div className="absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 border-yellow-400 rounded-tl-lg"></div>
              <div className="absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 border-yellow-400 rounded-tr-lg"></div>
              <div className="absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 border-yellow-400 rounded-bl-lg"></div>
              <div className="absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 border-yellow-400 rounded-br-lg"></div>
              <div className="absolute left-2 right-2 h-0.5 bg-yellow-400/90 shadow-[0_0_12px_#facc15] animate-pulse"></div>
            </div>

            {!qrError && (
              <button
                type="button"
                onClick={handleToggleTorch}
                className={`absolute top-3 left-3 z-20 p-2.5 rounded-xl backdrop-blur-md transition-all cursor-pointer shadow-md flex items-center gap-1.5 text-xs font-bold border ${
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
          </div>
          
          {qrError && (
            <div className="w-full bg-red-100 border border-red-400 text-red-900 px-3.5 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
              <span className="flex-1 leading-snug">{qrError}</span>
            </div>
          )}

          {simulationData && (
            <button
              type="button"
              onClick={() => {
                if (onScanQR) onScanQR(simulationData);
                onClose();
              }}
              className="w-full py-3 bg-black hover:bg-gray-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all"
            >
              <QrCode className="w-4 h-4 text-cyan-400" />
              <span>Simular Escaneo Correcto (Test)</span>
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-300 flex items-center justify-end bg-[#cbd5e1]">
          <button
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs cursor-pointer transition-all shadow-xs"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cancelar</span>
          </button>
        </div>
      </div>
    </div>
  );
};

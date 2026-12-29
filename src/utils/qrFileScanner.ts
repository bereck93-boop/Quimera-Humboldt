import { Html5Qrcode } from "html5-qrcode";
import jsQR from "jsqr";

/**
 * Robust utility to scan a QR code from a user-uploaded image File.
 * Combines jsQR (pure JS canvas pixel decoder) with Html5Qrcode as fallback.
 * Uses a dedicated hidden DOM element to avoid conflicts with live camera containers.
 */
export async function scanQrFromImageFile(file: File): Promise<string | null> {
  // Strategy 1: Decode using jsQR via HTML Canvas
  try {
    const jsQrResult = await scanWithJsQR(file);
    if (jsQrResult && jsQrResult.trim()) {
      return jsQrResult.trim();
    }
  } catch (err) {
    console.warn("jsQR image scan attempt failed, trying Html5Qrcode fallback...", err);
  }

  // Strategy 2: Decode using Html5Qrcode on a dedicated hidden DOM container
  try {
    let hiddenContainer = document.getElementById("qr-file-scanner-hidden-element");
    if (!hiddenContainer) {
      hiddenContainer = document.createElement("div");
      hiddenContainer.id = "qr-file-scanner-hidden-element";
      hiddenContainer.style.display = "none";
      document.body.appendChild(hiddenContainer);
    }

    const html5Qrcode = new Html5Qrcode("qr-file-scanner-hidden-element");
    const html5Result = await html5Qrcode.scanFile(file, false);
    try {
      await html5Qrcode.clear();
    } catch (e) {
      // ignore clear errors
    }
    if (html5Result && html5Result.trim()) {
      return html5Result.trim();
    }
  } catch (err) {
    console.warn("Html5Qrcode file scan failed:", err);
  }

  return null;
}

function scanWithJsQR(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }

          // Scale down if image is huge for faster and more accurate scanning
          let width = img.width;
          let height = img.height;
          const maxDim = 1200;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);

          const imageData = ctx.getImageData(0, 0, width, height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert",
          });

          if (code && code.data) {
            resolve(code.data);
            return;
          }

          // Try inverted colors if normal scan failed
          const codeInverted = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "onlyInvert",
          });

          if (codeInverted && codeInverted.data) {
            resolve(codeInverted.data);
            return;
          }

          resolve(null);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (err) => reject(err);
      img.src = e.target?.result as string;
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

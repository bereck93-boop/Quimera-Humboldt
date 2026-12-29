/**
 * Utility to stamp date and time watermark on the bottom-right corner of inspection photos.
 */

export const stampDateTimeOnCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  customDate?: Date
): void => {
  const now = customDate || new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  const stampText = `${dd}/${mm}/${yyyy} - ${hh}:${min}:${ss} Hrs.`;

  // Base dimension is min(width, height) so that landscape, portrait and square
  // photos have 100% uniform watermark scaling and spacing from the borders
  const baseDim = Math.min(width, height);

  // Calibrated strictly from user sample (395x567 -> 14px font, 22px top margin)
  let fontSize = Math.max(12, Math.round(baseDim * 0.0355));
  let topMargin = Math.max(14, Math.round(baseDim * 0.0557));

  ctx.save();
  ctx.font = `bold ${fontSize}px "Courier New", monospace, ui-monospace, sans-serif`;

  let textMetrics = ctx.measureText(stampText);
  let textWidth = textMetrics.width;
  let paddingX = Math.round(fontSize * 0.85);
  let paddingY = Math.round(fontSize * 0.48);
  let boxWidth = textWidth + paddingX * 2;
  let boxHeight = fontSize + paddingY * 2;

  // Ensure watermark never exceeds 86% of photo width so side margins are always preserved
  const maxBoxWidth = Math.round(width * 0.86);
  if (boxWidth > maxBoxWidth) {
    const scale = maxBoxWidth / boxWidth;
    fontSize = Math.max(10, Math.floor(fontSize * scale));
    topMargin = Math.max(10, Math.floor(topMargin * scale));
    ctx.font = `bold ${fontSize}px "Courier New", monospace, ui-monospace, sans-serif`;
    textMetrics = ctx.measureText(stampText);
    textWidth = textMetrics.width;
    paddingX = Math.round(fontSize * 0.75);
    paddingY = Math.round(fontSize * 0.42);
    boxWidth = textWidth + paddingX * 2;
    boxHeight = fontSize + paddingY * 2;
  }

  // Centered horizontally at the top with uniform top margin
  const boxX = Math.max(0, Math.round((width - boxWidth) / 2));
  const boxY = Math.max(0, topMargin);

  // Black capsule badge (solid black with rounded pill corners)
  ctx.fillStyle = "#000000";
  const radius = Math.min(14, Math.round(boxHeight / 2.5));

  ctx.beginPath();
  ctx.moveTo(boxX + radius, boxY);
  ctx.lineTo(boxX + boxWidth - radius, boxY);
  ctx.quadraticCurveTo(boxX + boxWidth, boxY, boxX + boxWidth, boxY + radius);
  ctx.lineTo(boxX + boxWidth, boxY + boxHeight - radius);
  ctx.quadraticCurveTo(boxX + boxWidth, boxY + boxHeight, boxX + boxWidth - radius, boxY + boxHeight);
  ctx.lineTo(boxX + radius, boxY + boxHeight);
  ctx.quadraticCurveTo(boxX, boxY + boxHeight, boxX, boxY + boxHeight - radius);
  ctx.lineTo(boxX, boxY + radius);
  ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY);
  ctx.closePath();
  ctx.fill();

  // Clean, crisp high-contrast border around the badge
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.08));
  ctx.stroke();

  // Crisp white monospace text, centered vertically and horizontally inside the badge
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stampText, boxX + boxWidth / 2, boxY + boxHeight / 2);

  ctx.restore();
};

/**
 * Stamps date and time on any Base64 DataURL image.
 */
export const stampDateTimeOnDataUrl = (
  dataUrl: string,
  customDate?: Date
): Promise<string> => {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith("data:image")) {
      resolve(dataUrl);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        let width = img.naturalWidth || img.width || 640;
        let height = img.naturalHeight || img.height || 480;

        // Normalize massive images to max 1600px to keep collage rendering crisp, fast and watermarks equal
        const maxDim = 1600;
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

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        stampDateTimeOnCanvas(ctx, width, height, customDate);
        resolve(canvas.toDataURL("image/jpeg", 0.90));
      } catch (err) {
        console.error("Error stamping image date/time watermark:", err);
        resolve(dataUrl);
      }
    };
    img.onerror = () => {
      resolve(dataUrl);
    };
    img.src = dataUrl;
  });
};

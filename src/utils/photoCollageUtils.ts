export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 1200;
const BORDER = 4; // Dark framing border thickness
const GUTTER = 8; // White spacing between photos

/**
 * Calculates equitable rectangle coordinates for N photos (1 to 10)
 */
export function getCollageLayout(count: number, width = CANVAS_WIDTH, height = CANVAS_HEIGHT): RectBox[] {
  const x0 = BORDER + GUTTER;
  const y0 = BORDER + GUTTER;
  const innerW = width - (BORDER + GUTTER) * 2;
  const innerH = height - (BORDER + GUTTER) * 2;

  if (count <= 1) {
    return [{ x: x0, y: y0, w: innerW, h: innerH }];
  }

  if (count === 2) {
    const colW = Math.floor((innerW - GUTTER) / 2);
    return [
      { x: x0, y: y0, w: colW, h: innerH },
      { x: x0 + colW + GUTTER, y: y0, w: innerW - colW - GUTTER, h: innerH },
    ];
  }

  if (count === 3) {
    const leftW = Math.round(innerW * 0.64);
    const rightW = innerW - leftW - GUTTER;
    const rightTopH = Math.round((innerH - GUTTER) / 2);
    const rightBotH = innerH - rightTopH - GUTTER;

    return [
      { x: x0, y: y0, w: leftW, h: innerH },
      { x: x0 + leftW + GUTTER, y: y0, w: rightW, h: rightTopH },
      { x: x0 + leftW + GUTTER, y: y0 + rightTopH + GUTTER, w: rightW, h: rightBotH },
    ];
  }

  if (count === 4) {
    const colW = Math.floor((innerW - GUTTER) / 2);
    const rowH = Math.floor((innerH - GUTTER) / 2);
    const colW2 = innerW - colW - GUTTER;
    const rowH2 = innerH - rowH - GUTTER;

    return [
      { x: x0, y: y0, w: colW, h: rowH },
      { x: x0 + colW + GUTTER, y: y0, w: colW2, h: rowH },
      { x: x0, y: y0 + rowH + GUTTER, w: colW, h: rowH2 },
      { x: x0 + colW + GUTTER, y: y0 + rowH + GUTTER, w: colW2, h: rowH2 },
    ];
  }

  if (count === 5) {
    const topH = Math.round(innerH * 0.52);
    const botH = innerH - topH - GUTTER;

    const topW1 = Math.floor((innerW - GUTTER) / 2);
    const topW2 = innerW - topW1 - GUTTER;

    const botW = Math.floor((innerW - 2 * GUTTER) / 3);
    const botW3 = innerW - 2 * botW - 2 * GUTTER;

    return [
      { x: x0, y: y0, w: topW1, h: topH },
      { x: x0 + topW1 + GUTTER, y: y0, w: topW2, h: topH },
      { x: x0, y: y0 + topH + GUTTER, w: botW, h: botH },
      { x: x0 + botW + GUTTER, y: y0 + topH + GUTTER, w: botW, h: botH },
      { x: x0 + 2 * (botW + GUTTER), y: y0 + topH + GUTTER, w: botW3, h: botH },
    ];
  }

  if (count === 6) {
    const topH = Math.round(innerH * 0.65);
    const botH = innerH - topH - GUTTER;

    const leftW = Math.round(innerW * 0.65);
    const rightW = innerW - leftW - GUTTER;

    const rightTopH = Math.round((topH - GUTTER) / 2);
    const rightBotH = topH - rightTopH - GUTTER;

    const colW = Math.floor((innerW - 2 * GUTTER) / 3);
    const colW3 = innerW - 2 * colW - 2 * GUTTER;

    return [
      { x: x0, y: y0, w: leftW, h: topH },
      { x: x0 + leftW + GUTTER, y: y0, w: rightW, h: rightTopH },
      { x: x0 + leftW + GUTTER, y: y0 + rightTopH + GUTTER, w: rightW, h: rightBotH },
      { x: x0, y: y0 + topH + GUTTER, w: colW, h: botH },
      { x: x0 + colW + GUTTER, y: y0 + topH + GUTTER, w: colW, h: botH },
      { x: x0 + 2 * (colW + GUTTER), y: y0 + topH + GUTTER, w: colW3, h: botH },
    ];
  }

  // Helper for balanced multi-row layouts (7 to 10 photos)
  const buildRowsLayout = (rowCounts: number[], rowHeightsRatio: number[]): RectBox[] => {
    const boxes: RectBox[] = [];
    const totalGapY = (rowCounts.length - 1) * GUTTER;
    const availH = innerH - totalGapY;
    let curY = y0;

    rowCounts.forEach((cols, rIdx) => {
      const isLastRow = rIdx === rowCounts.length - 1;
      const rowH = isLastRow
        ? y0 + innerH - curY
        : Math.round(availH * rowHeightsRatio[rIdx]);
      const colW = Math.floor((innerW - (cols - 1) * GUTTER) / cols);
      let curX = x0;

      for (let c = 0; c < cols; c++) {
        const isLastCol = c === cols - 1;
        const w = isLastCol ? x0 + innerW - curX : colW;
        boxes.push({ x: curX, y: curY, w, h: rowH });
        curX += w + GUTTER;
      }
      curY += rowH + GUTTER;
    });

    return boxes;
  };

  if (count === 7) {
    return buildRowsLayout([2, 2, 3], [0.36, 0.32, 0.32]);
  }

  if (count === 8) {
    return buildRowsLayout([2, 3, 3], [0.36, 0.32, 0.32]);
  }

  if (count === 9) {
    return buildRowsLayout([3, 3, 3], [1 / 3, 1 / 3, 1 / 3]);
  }

  if (count === 10) {
    // 10 photos: 3 + 3 + 4
    return buildRowsLayout([3, 3, 4], [0.34, 0.33, 0.33]);
  }

  // More than 10 photos: balanced dynamic grid
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const rowCounts: number[] = [];
  let remaining = count;
  for (let r = 0; r < rows; r++) {
    const rowsLeft = rows - r;
    const take = Math.ceil(remaining / rowsLeft);
    rowCounts.push(take);
    remaining -= take;
  }
  const ratios = rowCounts.map(() => 1 / rowCounts.length);
  return buildRowsLayout(rowCounts, ratios);
}

/**
 * Draws an image with object-fit: cover inside a target rectangle.
 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) return;

  const imgRatio = imgW / imgH;
  const targetRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sWidth = imgW;
  let sHeight = imgH;

  if (imgRatio > targetRatio) {
    // Symmetrical horizontal crop so the center of the image remains centered
    sWidth = imgH * targetRatio;
    sx = (imgW - sWidth) / 2;
    sy = 0;
  } else {
    // Symmetrical vertical crop
    sHeight = imgW / targetRatio;
    sx = 0;
    sy = (imgH - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, x, y, w, h);
}

/**
 * Loads an image URL into an HTMLImageElement
 */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

/**
 * Formats or normalizes timestamp for the collage watermark strictly as:
 * 00/00/0000 - 00:00 Hrs.
 * Displays the exact date and time (HH:MM) when the "Registrar" button was pressed.
 */
export function formatCollageTimestamp(input?: any): string {
  let datePart = "";
  let timePart = "";

  if (typeof input === "string") {
    // Look for DD/MM/YYYY pattern
    const dMatch = input.match(/(\d{2}\/\d{2}\/\d{4})/);
    if (dMatch) datePart = dMatch[1];
    // Look for HH:MM pattern (avoiding year digits)
    const tMatch = input.match(/(?:^|\s|-|T)(\d{1,2}:\d{2})(?::\d{2})?(?:\s|$|Hrs)/i);
    if (tMatch) {
      const parts = tMatch[1].split(":");
      timePart = `${parts[0].padStart(2, "0")}:${parts[1]}`;
    }
  } else if (input && typeof input === "object") {
    // If a record object is passed
    if (input.fecha) {
      const dMatch = String(input.fecha).match(/(\d{2}\/\d{2}\/\d{4})/);
      if (dMatch) datePart = dMatch[1];
    }
    // Check hora (which is the exact moment when the user clicked "Registrar")
    if (input.hora) {
      const tMatch = String(input.hora).match(/(\d{1,2}:\d{2})/);
      if (tMatch) {
        const parts = tMatch[1].split(":");
        timePart = `${parts[0].padStart(2, "0")}:${parts[1]}`;
      }
    }
    // Fallback to closeTime
    if (!timePart && input.closeTime) {
      const tMatch = String(input.closeTime).match(/(\d{1,2}:\d{2})/);
      if (tMatch) {
        const parts = tMatch[1].split(":");
        timePart = `${parts[0].padStart(2, "0")}:${parts[1]}`;
      }
    }
    // Fallback to fechaHora
    if (!datePart && input.fechaHora) {
      const dMatch = String(input.fechaHora).match(/(\d{2}\/\d{2}\/\d{4})/);
      if (dMatch) datePart = dMatch[1];
    }
  }

  // Fallback to current time if either is missing
  const now = new Date();
  if (!datePart) {
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    datePart = `${dd}/${mm}/${yyyy}`;
  }
  if (!timePart) {
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    timePart = `${hh}:${min}`;
  }

  return `${datePart} - ${timePart} Hrs.`;
}

/**
 * Stamps a single date and time watermark pill on the bottom-right of the whole collage.
 */
export function stampCollageWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  customText?: any
) {
  const stampText = formatCollageTimestamp(customText);

  // Proportional font sizing for 1200x1200px canvas
  const fontSize = Math.max(16, Math.round(width * 0.022)); // ~26.4px at 1200w
  ctx.save();
  ctx.font = `bold ${fontSize}px "Courier New", monospace, ui-monospace, sans-serif`;

  const textMetrics = ctx.measureText(stampText);
  const textWidth = textMetrics.width;
  const paddingX = Math.round(fontSize * 0.7);
  const paddingY = Math.round(fontSize * 0.45);
  const boxWidth = textWidth + paddingX * 2;
  const boxHeight = fontSize + paddingY * 2;

  // Margin from right and bottom edges of the collage (placed where marked with red line)
  const marginX = 24;
  const marginY = 24;

  const boxX = Math.max(0, width - boxWidth - marginX);
  const boxY = Math.max(0, height - boxHeight - marginY);

  // Black box (solid black with rounded corners)
  ctx.fillStyle = "#000000";
  const radius = Math.min(8, Math.round(boxHeight / 3.2));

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

  // Subtle border around the black box for guaranteed contrast against any photo background
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.07));
  ctx.stroke();

  // Crisp high-contrast white text, centered inside the pill
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stampText, boxX + boxWidth / 2, boxY + boxHeight / 2);

  ctx.restore();
}

/**
 * Generates an HTMLCanvasElement with the photo grid collage and ONE single date/time watermark at bottom-right.
 */
export async function generatePhotoCollageCanvas(
  photos: string[],
  customTimestampText?: any
): Promise<HTMLCanvasElement | null> {
  const validPhotos = photos.filter(Boolean);
  if (validPhotos.length === 0) return null;

  const count = validPhotos.length;
  const layout = getCollageLayout(count, CANVAS_WIDTH, CANVAS_HEIGHT);

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Background for photo grid section
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const loadedImages = await Promise.all(
    validPhotos.slice(0, count).map((p) =>
      loadImage(p).catch((err) => {
        console.warn("Error loading collage image:", err);
        return null;
      })
    )
  );

  loadedImages.forEach((img, idx) => {
    if (!img) return;
    const box = layout[idx];
    if (!box) return;

    drawImageCover(ctx, img, box.x, box.y, box.w, box.h);
  });

  // Outer framing border around photo collage grid
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = BORDER * 2;
  ctx.strokeRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Single date & time stamp watermark at the bottom-right corner of the whole collage
  stampCollageWatermark(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, customTimestampText);

  return canvas;
}

/**
 * Returns a PNG Blob of the photo collage grid with single bottom-right watermark, ready for ClipboardItem or download.
 */
export async function createPhotoCollageBlob(
  photos: string[],
  customTimestampText?: any
): Promise<Blob | null> {
  const canvas = await generatePhotoCollageCanvas(photos, customTimestampText);
  if (!canvas) return null;

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png", 0.95);
  });
}

/**
 * Returns a data URL (PNG) of the photo collage grid with single bottom-right watermark.
 */
export async function createPhotoCollageDataUrl(
  photos: string[],
  customTimestampText?: any
): Promise<string | null> {
  const canvas = await generatePhotoCollageCanvas(photos, customTimestampText);
  if (!canvas) return null;
  return canvas.toDataURL("image/png", 0.95);
}

/**
 * Compresses/resizes an image data URL to a lightweight JPEG so up to 10 photos
 * remain compact for fast mobile uploads and database limits.
 */
export function compressImageDataUrl(
  dataUrl: string,
  maxDimension = 1024,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith("data:image/")) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(dataUrl);
          return;
        }
        if (w > maxDimension || h > maxDimension) {
          const ratio = Math.min(maxDimension / w, maxDimension / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

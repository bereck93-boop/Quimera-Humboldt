export type DocumentScanFilter = "color" | "bw" | "original";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Computes an adaptive black & white "scanner" effect using an integral image
 * so uneven lighting/shadows turn into crisp white paper with legible dark ink.
 */
function applyAdaptiveBwFilter(data: Uint8ClampedArray, width: number, height: number) {
  const total = width * height;
  const gray = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  // Build summed-area table (stride = width + 1)
  const stride = width + 1;
  const sat = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const satRow = (y + 1) * stride;
    const satPrevRow = y * stride;
    const gRow = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += gray[gRow + x];
      sat[satRow + x + 1] = sat[satPrevRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(12, Math.min(36, Math.round(Math.min(width, height) * 0.03)));
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const satY0 = y0 * stride;
    const satY1 = (y1 + 1) * stride;
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        sat[satY1 + x1 + 1] -
        sat[satY0 + x1 + 1] -
        sat[satY1 + x0] +
        sat[satY0 + x0];
      const mean = sum / area;
      const val = gray[rowOff + x];

      // Crisp adaptive threshold: pure white background with dark, legible fine ink
      const diff = mean - val;
      let out: number;
      if (diff <= 6) {
        out = 255;
      } else if (diff >= 21) {
        out = Math.max(0, Math.round(255 - (diff - 6) * 14));
      } else {
        const t = (diff - 6) / 15;
        out = Math.round(255 * (1 - t * t * 0.96));
      }

      const idx = (rowOff + x) * 4;
      data[idx] = out;
      data[idx + 1] = out;
      data[idx + 2] = out;
    }
  }
}

/**
 * Applies a "color document scanner" filter: removes shadows via local illumination
 * normalization, stretches white/black points, and applies mild unsharp sharpening.
 */
function applyEnhancedColorFilter(data: Uint8ClampedArray, width: number, height: number) {
  const total = width * height;
  const lum = new Float32Array(total);
  const hist = new Uint32Array(256);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const l = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    lum[i] = l;
    const bin = Math.max(0, Math.min(255, Math.round(l)));
    hist[bin]++;
  }

  // Compute 2nd and 96th percentile luminance for clean white paper & dark ink
  let cumulative = 0;
  let pLow = 0;
  let pHigh = 255;
  const lowTarget = total * 0.02;
  const highTarget = total * 0.96;
  let foundLow = false;
  for (let i = 0; i < 256; i++) {
    cumulative += hist[i];
    if (!foundLow && cumulative >= lowTarget) {
      pLow = i;
      foundLow = true;
    }
    if (cumulative >= highTarget) {
      pHigh = i;
      break;
    }
  }
  const range = Math.max(60, pHigh - pLow);

  // Integral image of luminance for gentle shadow flattening
  const stride = width + 1;
  const sat = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const satRow = (y + 1) * stride;
    const satPrevRow = y * stride;
    const lRow = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += lum[lRow + x];
      sat[satRow + x + 1] = sat[satPrevRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(20, Math.min(54, Math.round(Math.min(width, height) * 0.055)));
  const outCopy = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const satY0 = y0 * stride;
    const satY1 = (y1 + 1) * stride;
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const localMean =
        (sat[satY1 + x1 + 1] - sat[satY0 + x1 + 1] - sat[satY1 + x0] + sat[satY0 + x0]) / area;

      const idx = (rowOff + x) * 4;
      // Local illumination boost flattens phone shadows while keeping ink & stamps rich
      const illumGain = localMean > 20 ? Math.min(1.85, Math.max(0.85, 228 / localMean)) : 1;

      for (let c = 0; c < 3; c++) {
        const balanced = data[idx + c] * (0.65 + 0.35 * illumGain);
        // Contrast stretch toward crisp white background
        let v = ((balanced - pLow * 0.72) / (range * 0.96)) * 255;
        // Gently push very bright near-white pixels to pure white
        if (v > 234) {
          v = 234 + (v - 234) * 1.65;
        }
        outCopy[idx + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
      outCopy[idx + 3] = 255;
    }
  }

  // Subtle sharpening pass for crisp text
  const amount = 0.28;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const top = ((y - 1) * width + x) * 4;
      const bot = ((y + 1) * width + x) * 4;
      const left = (y * width + (x - 1)) * 4;
      const right = (y * width + (x + 1)) * 4;
      for (let c = 0; c < 3; c++) {
        const lap =
          4 * outCopy[idx + c] -
          outCopy[top + c] -
          outCopy[bot + c] -
          outCopy[left + c] -
          outCopy[right + c];
        data[idx + c] = Math.max(0, Math.min(255, Math.round(outCopy[idx + c] + amount * lap)));
      }
    }
  }
}

/**
 * Digitalizes a raw photographed document with rotation and optional scanner filter.
 */
export async function digitalizeDocumentImage(
  sourceDataUrl: string,
  filter: DocumentScanFilter,
  rotationDeg = 0,
  maxDimension = 1800,
  jpegQuality = 0.9
): Promise<string> {
  const img = await loadImage(sourceDataUrl);
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swapDims = normRot === 90 || normRot === 270;

  let srcW = img.naturalWidth || img.width;
  let srcH = img.naturalHeight || img.height;
  let drawW = swapDims ? srcH : srcW;
  let drawH = swapDims ? srcW : srcH;

  if (drawW > maxDimension || drawH > maxDimension) {
    const scale = maxDimension / Math.max(drawW, drawH);
    drawW = Math.round(drawW * scale);
    drawH = Math.round(drawH * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = drawW;
  canvas.height = drawH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return sourceDataUrl;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, drawW, drawH);

  ctx.save();
  ctx.translate(drawW / 2, drawH / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  if (swapDims) {
    ctx.drawImage(img, -drawH / 2, -drawW / 2, drawH, drawW);
  } else {
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();

  if (filter !== "original") {
    const imgData = ctx.getImageData(0, 0, drawW, drawH);
    if (filter === "bw") {
      applyAdaptiveBwFilter(imgData.data, drawW, drawH);
    } else if (filter === "color") {
      applyEnhancedColorFilter(imgData.data, drawW, drawH);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas.toDataURL("image/jpeg", jpegQuality);
}

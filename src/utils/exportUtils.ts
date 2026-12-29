import ExcelJS from "exceljs";
import config from "../../firebase-applet-config.json";
import { showAppToast } from "../components/SuccessToast";

interface PreparedExcelImage {
  base64: string;
  extension: "jpeg" | "png";
  width: number;
  height: number;
}

/**
 * Loads any image source (data URL, blob URL, or HTTP/local path),
 * normalizes it to JPEG via an offscreen canvas (ExcelJS does not support WebP),
 * caps dimensions for fast lightweight spreadsheets, and returns base64 + aspect ratio.
 */
async function prepareImageForExcel(src: string): Promise<PreparedExcelImage | null> {
  if (!src || typeof src !== "string") return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  const loadImageElement = (url: string, withCors: boolean): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      if (withCors && !url.startsWith("data:") && !url.startsWith("blob:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });

  let imgEl: HTMLImageElement | null = null;
  try {
    imgEl = await loadImageElement(trimmed, true);
  } catch {
    if (!trimmed.startsWith("data:") && !trimmed.startsWith("blob:")) {
      try {
        const res = await fetch(trimmed);
        if (res.ok) {
          const blob = await res.blob();
          const objectUrl = URL.createObjectURL(blob);
          try {
            imgEl = await loadImageElement(objectUrl, false);
          } finally {
            URL.revokeObjectURL(objectUrl);
          }
        }
      } catch {
        imgEl = null;
      }
    }
  }

  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) {
    return null;
  }

  try {
    const maxSide = 440;
    let w = imgEl.naturalWidth;
    let h = imgEl.naturalHeight;
    if (w > maxSide || h > maxSide) {
      if (w >= h) {
        h = Math.max(1, Math.round((h * maxSide) / w));
        w = maxSide;
      } else {
        w = Math.max(1, Math.round((w * maxSide) / h));
        h = maxSide;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // White backdrop in case PNG has transparency
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(imgEl, 0, 0, w, h);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const commaIdx = dataUrl.indexOf(",");
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    return {
      base64,
      extension: "jpeg",
      width: w,
      height: h,
    };
  } catch (err) {
    console.warn("Could not process image for Excel export:", err);
    return null;
  }
}

/**
 * Exports data to an Excel file (.xlsx) with embedded images (for Colaboradores, Contratistas, Extras, Recorridos)
 * and downloads it directly to the user's device.
 */
export async function exportToExcel(
  data: any[],
  fileName: string,
  sheetName: string = "Registros"
): Promise<{ buffer: ArrayBuffer; fileName: string } | null> {
  if (!data || data.length === 0) {
    showAppToast({
      title: "Sin datos para descargar",
      detail: "No se encontraron registros para exportar",
      moduleLabel: (sheetName || fileName || "EXCEL").toUpperCase(),
      type: "info",
    });
    return null;
  }

  const hasMultiPhotos = data.some((item) => Array.isArray(item?.photos));
  const singleImageSlots: {
    header: string;
    key:
      | "fotoUrl"
      | "evidenciaFotoUrl"
      | "evidenciaDocumentoUrl"
      | "evidenciaEgresoFotoUrl"
      | "evidenciaEgresoDocumentoUrl";
  }[] = [];

  if (!hasMultiPhotos) {
    const hasEgresoEv = data.some(
      (item) =>
        (typeof item?.evidenciaEgresoFotoUrl === "string" &&
          item.evidenciaEgresoFotoUrl.trim().length > 0) ||
        (typeof item?.evidenciaEgresoDocumentoUrl === "string" &&
          item.evidenciaEgresoDocumentoUrl.trim().length > 0)
    );
    if (data.some((item) => typeof item?.fotoUrl === "string" && item.fotoUrl.trim().length > 0)) {
      singleImageSlots.push({ header: "Fotografía", key: "fotoUrl" });
    }
    if (
      data.some(
        (item) =>
          typeof item?.evidenciaFotoUrl === "string" && item.evidenciaFotoUrl.trim().length > 0
      )
    ) {
      singleImageSlots.push({
        header: hasEgresoEv ? "Evidencia Ingreso (Foto)" : "Evidencia (Foto)",
        key: "evidenciaFotoUrl",
      });
    }
    if (
      data.some(
        (item) =>
          typeof item?.evidenciaDocumentoUrl === "string" &&
          item.evidenciaDocumentoUrl.trim().length > 0
      )
    ) {
      singleImageSlots.push({
        header: hasEgresoEv ? "Evidencia Ingreso (Documento)" : "Evidencia (Documento)",
        key: "evidenciaDocumentoUrl",
      });
    }
    if (
      data.some(
        (item) =>
          typeof item?.evidenciaEgresoFotoUrl === "string" &&
          item.evidenciaEgresoFotoUrl.trim().length > 0
      )
    ) {
      singleImageSlots.push({
        header: "Evidencia Egreso (Foto)",
        key: "evidenciaEgresoFotoUrl",
      });
    }
    if (
      data.some(
        (item) =>
          typeof item?.evidenciaEgresoDocumentoUrl === "string" &&
          item.evidenciaEgresoDocumentoUrl.trim().length > 0
      )
    ) {
      singleImageSlots.push({
        header: "Evidencia Egreso (Documento)",
        key: "evidenciaEgresoDocumentoUrl",
      });
    }
  }

  const rowImagesList: string[][] = data.map((item) => {
    if (hasMultiPhotos) {
      return Array.isArray(item?.photos)
        ? item.photos.filter((p: any) => typeof p === "string" && p.trim().length > 0)
        : [];
    }
    return singleImageSlots.map((slot) => {
      const val = item?.[slot.key];
      return typeof val === "string" ? val.trim() : "";
    });
  });

  const cleanData = data.map((item) => {
    const copy: Record<string, any> = {};

    // 1. Vird Card (Record)
    if (item.responsableEntrega !== undefined && item.codigo !== undefined) {
      copy["Responsable Entrega"] = item.responsableEntrega || "-";
      copy["Código"] = item.codigo || "-";
      copy["Nombre y Apellido"] = item.nombreApellido || item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Fecha y Hora"] = item.fechaHora || "-";
      copy["Estatus"] = item.estatus || "-";
      return copy;
    }

    // 2. Radios (Record)
    if (
      item.responsableEntrega !== undefined &&
      (item.numeroRadio !== undefined || item.serialRadio !== undefined)
    ) {
      copy["Responsable Entrega"] = item.responsableEntrega || "-";
      copy["Número Radio"] = item.numeroRadio || "-";
      copy["Nombre y Apellido"] = item.nombreApellido || item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Fecha y Hora"] = item.fechaHora || "-";
      copy["Estatus"] = item.estatus || "-";
      return copy;
    }

    // 3. Candados (Record)
    if (item.responsableEntrega !== undefined && item.numCandado !== undefined) {
      copy["Responsable Entrega"] = item.responsableEntrega || "-";
      copy["Nº Candado"] = item.numCandado || "-";
      copy["Nombre y Apellido"] = item.nombreApellido || item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Fecha y Hora"] = item.fechaHora || "-";
      copy["Estatus"] = item.estatus || "-";
      return copy;
    }

    // 4. Planta Eléctrica (Record)
    if (item.respSeguridad !== undefined && item.tipo !== undefined) {
      copy["Fecha y Hora"] = item.fechaHora || "-";
      copy["Tipo"] = item.tipo || "-";
      copy["Resp. Seguridad"] = item.respSeguridad || "-";
      copy["Resp. Ingeniería"] = item.respIngenieria || "-";
      copy["Observación"] = item.observacion || "-";
      return copy;
    }

    // 5. Gestión de Materiales (Record)
    if (item.vehiculo !== undefined && item.descripcion !== undefined && item.sentido !== undefined) {
      copy["Fecha y Hora"] = item.fechaHora || "-";
      copy["Conductor"] = item.conductor || "-";
      copy["Vehículo"] = item.vehiculo || "-";
      copy["Descripción"] = item.descripcion || "-";
      copy["Observación"] = item.observacion || "-";
      copy["Responsable"] = item.responsable || "N/A";
      copy["Sentido"] = item.sentido || "-";
      return copy;
    }

    // 6. Toyota Traslados (Record)
    if (item.ticket !== undefined && item.conductor !== undefined && item.sentido !== undefined) {
      const personasArr: string[] = Array.isArray(item.personas)
        ? item.personas.filter((p: any) => typeof p === "string" && p.trim().length > 0)
        : [
            item.persona1, item.persona2, item.persona3, item.persona4,
            item.persona5, item.persona6, item.persona7, item.persona8,
            item.persona9, item.persona10, item.persona11, item.persona12,
          ].filter((p: any) => typeof p === "string" && p.trim().length > 0);
      const count = personasArr.length > 0 ? personasArr.length : Number(item.pax) || 0;
      copy["Fecha y Hora"] = item.fechaHora || `${item.fecha || ""} ${item.hora || ""}`.trim() || "-";
      copy["Conductor"] = item.conductor || "-";
      copy["Sentido"] = item.sentido || "-";
      copy["Ticket"] = item.ticket || "-";
      copy["Personas (PAX)"] = `${count} PAX`;
      copy["Pasajeros"] = personasArr.join(", ") || "-";
      return copy;
    }

    // 7. Colaboradores (Record)
    if (item.nombreApellido && item.cargo !== undefined) {
      copy["Nombre y Apellido"] = item.nombreApellido;
      copy["Cargo"] = item.cargo || "-";
      copy["Departamento"] = item.departamento || "-";
      if (item.fechaHoraEgreso || item.estatus === "Egresado") {
        copy["Fecha y Hora de Ingreso"] = item.fechaHoraIngreso || item.fechaHora || "-";
        copy["Fecha y Hora de Egreso"] = item.fechaHoraEgreso || "-";
      } else {
        copy["Fecha y Hora"] = item.fechaHoraIngreso || item.fechaHora || "-";
      }
      copy["Estatus"] =
        item.estatus === "Activo"
          ? "Ingreso"
          : item.estatus === "Egresado"
            ? "Egreso"
            : item.estatus || "-";
      return copy;
    }

    // 8. DirectoryItem Colaboradores
    if (item.nombre && (item.cargo !== undefined || item.departamento !== undefined) && item.codigo === undefined && item.serialRadio === undefined && item.numeroRadio === undefined && item.numCandado === undefined) {
      copy["Nombre y Apellido"] = item.nombre;
      copy["Cédula de Identidad"] = item.cedula || "-";
      copy["Cargo"] = item.cargo || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Número de Teléfono"] = item.telefono || "-";
      copy["Fecha de Ingreso a la Organización"] = item.fechaIngreso || "-";
      return copy;
    }

    // 9. Contratistas (Record or DirectoryItem)
    if ((item.nombreApellido || item.nombre) && item.empresa !== undefined) {
      copy["Nombre y Apellido"] = item.nombreApellido || item.nombre;
      copy["Cédula"] = item.cedula || "-";
      copy["Empresa"] = item.empresa || "-";
      copy["Observación"] = item.observacion || "-";
      if (item.fechaHoraIngreso || item.fechaHora) {
        if (item.fechaHoraEgreso || item.estatus === "Egresado") {
          copy["Fecha y Hora de Ingreso"] = item.fechaHoraIngreso || item.fechaHora || "-";
          copy["Fecha y Hora de Egreso"] = item.fechaHoraEgreso || "-";
        } else {
          copy["Fecha y Hora"] = item.fechaHoraIngreso || item.fechaHora || "-";
        }
        copy["Estatus"] =
          item.estatus === "Activo"
            ? "Ingreso"
            : item.estatus === "Egresado"
              ? "Egreso"
              : item.estatus || "-";
      }
      return copy;
    }

    // 10. Extras (Record or DirectoryItem)
    if ((item.nombreApellido || item.nombre) && item.dependencia !== undefined) {
      copy["Nombre y Apellido"] = item.nombreApellido || item.nombre;
      copy["Cédula"] = item.cedula || "-";
      copy["Dependencia"] = item.dependencia || "-";
      copy["Observación"] = item.observacion || "-";
      if (item.fechaHoraIngreso || item.fechaHora) {
        if (item.fechaHoraEgreso || item.estatus === "Egresado") {
          copy["Fecha y Hora de Ingreso"] = item.fechaHoraIngreso || item.fechaHora || "-";
          copy["Fecha y Hora de Egreso"] = item.fechaHoraEgreso || "-";
        } else {
          copy["Fecha y Hora"] = item.fechaHoraIngreso || item.fechaHora || "-";
        }
        copy["Estatus"] =
          item.estatus === "Activo"
            ? "Ingreso"
            : item.estatus === "Egresado"
              ? "Egreso"
              : item.estatus || "-";
      }
      return copy;
    }

    // 11. DirectoryItem VirdCard / Radios / Candados
    if (item.codigo !== undefined && item.departamento !== undefined) {
      copy["Código Tarjeta"] = item.codigo;
      copy["Nombre y Apellido"] = item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      return copy;
    }

    if (item.serialRadio !== undefined || item.numeroRadio !== undefined) {
      copy["Serial"] = item.serialRadio || "-";
      copy["Número Radio"] = item.numeroRadio || "-";
      copy["Nombre y Apellido"] = item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Observación"] = item.observacion || "-";
      return copy;
    }

    if (item.numCandado !== undefined) {
      copy["N° Candado"] = item.numCandado || "-";
      copy["Nombre y Apellido"] = item.nombre || "-";
      copy["Departamento"] = item.departamento || "-";
      copy["Clave"] = item.clave || "-";
      copy["Observación"] = item.observacion || "-";
      return copy;
    }

    // 12. Combustible (Record)
    if (item.tipoCombustible && item.cantidad !== undefined) {
      copy["Fecha y Hora"] = item.fechaHora || `${item.fecha || ""} ${item.hora || ""}`.trim() || "-";
      copy["Tipo"] = item.tipoTransaccion || "-";
      copy["Responsable"] = item.responsable || "-";
      copy["Cantidad (L)"] = Number(item.cantidad ?? 0).toFixed(2);
      copy["Conductor"] = item.conductor || "-";
      copy["Departamento / Empresa"] = item.departamento || "-";
      copy["Reporta"] = item.reporta || "-";
      copy["Observación"] = item.observacion || "-";
      return copy;
    }

    const skipKeys = new Set([
      "id",
      "timestamp",
      "fotoUrl",
      "evidenciaFotoUrl",
      "evidenciaDocumentoUrl",
      "evidenciaEgresoFotoUrl",
      "evidenciaEgresoDocumentoUrl",
      "photos",
      "isDeleted",
      "deletedAt",
      "createdAt",
      "updatedAt",
    ]);
    Object.keys(item).forEach((k) => {
      if (!skipKeys.has(k)) {
        copy[k] = item[k];
      }
    });
    return copy;
  });

  // Collect ordered union of all text columns
  const textHeaders: string[] = [];
  const headerSet = new Set<string>();
  cleanData.forEach((rowObj) => {
    Object.keys(rowObj).forEach((key) => {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        textHeaders.push(key);
      }
    });
  });

  const maxImagesPerRow = hasMultiPhotos
    ? Math.max(0, ...rowImagesList.map((imgs) => imgs.length))
    : singleImageSlots.length;
  const hasAnyImages = maxImagesPerRow > 0;
  const imageHeaders: string[] = [];
  if (hasAnyImages) {
    if (hasMultiPhotos) {
      for (let i = 1; i <= maxImagesPerRow; i++) {
        imageHeaders.push(`Foto ${i}`);
      }
    } else {
      singleImageSlots.forEach((slot) => {
        imageHeaders.push(slot.header);
      });
    }
  }

  const allHeaders = [...textHeaders, ...imageHeaders];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Control de Acceso";
  workbook.created = new Date();

  const safeSheetName =
    (sheetName || "Registros").replace(/[\\/*?:[\]]/g, " ").slice(0, 31).trim() || "Registros";
  const worksheet = workbook.addWorksheet(safeSheetName);
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  // Column sizing
  const IMAGE_COL_WIDTH_CHARS = 25;
  const IMAGE_ROW_HEIGHT_PT = 98;
  const CELL_WIDTH_PX = 180;
  const CELL_HEIGHT_PX = Math.round((IMAGE_ROW_HEIGHT_PT * 96) / 72); // ~131px
  const MAX_IMG_BOX_W = 156;
  const MAX_IMG_BOX_H = 114;

  worksheet.columns = allHeaders.map((header, idx) => {
    if (idx >= textHeaders.length) {
      return { header, key: `col_${idx}`, width: IMAGE_COL_WIDTH_CHARS };
    }
    const maxDataLen = cleanData.reduce((acc, rowObj) => {
      const valStr = rowObj[header] !== undefined && rowObj[header] !== null ? String(rowObj[header]) : "";
      const longestLine = valStr.split("\n").reduce((m, line) => Math.max(m, line.length), 0);
      return Math.max(acc, Math.min(longestLine, 52));
    }, header.length);
    return { header, key: `col_${idx}`, width: Math.max(15, Math.min(50, maxDataLen + 5)) };
  });

  const thinBlackBorder = {
    top: { style: "thin" as const, color: { argb: "FF000000" } },
    left: { style: "thin" as const, color: { argb: "FF000000" } },
    bottom: { style: "thin" as const, color: { argb: "FF000000" } },
    right: { style: "thin" as const, color: { argb: "FF000000" } },
  };

  // Style Header Row
  const headerRow = worksheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1C1D22" },
    };
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
    cell.border = thinBlackBorder;
  });

  // Prepare images in parallel batches before populating rows
  const preparedImagesByRow: (PreparedExcelImage | null)[][] = [];
  if (hasAnyImages) {
    for (let r = 0; r < rowImagesList.length; r++) {
      const imgs = rowImagesList[r];
      const prepared = await Promise.all(imgs.map((src) => prepareImageForExcel(src)));
      preparedImagesByRow.push(prepared);
    }
  }

  // Add Data Rows + Embedded Images
  for (let idx = 0; idx < cleanData.length; idx++) {
    const rowObj = cleanData[idx];
    const rowValues: any[] = textHeaders.map((h) => {
      const val = rowObj[h];
      return val !== undefined && val !== null && val !== "" ? val : "-";
    });

    const rowPreparedImgs = preparedImagesByRow[idx] || [];
    for (let imgSlot = 0; imgSlot < imageHeaders.length; imgSlot++) {
      const rawSrc = rowImagesList[idx]?.[imgSlot];
      const prepared = rowPreparedImgs[imgSlot];
      if (prepared) {
        rowValues.push(""); // Image will sit cleanly inside this cell
      } else if (rawSrc) {
        rowValues.push("Imagen no disponible");
      } else {
        rowValues.push(hasMultiPhotos ? "-" : "Sin fotografía");
      }
    }

    const row = worksheet.addRow(rowValues);
    const hasEmbeddedInRow = rowPreparedImgs.some(Boolean);

    if (hasEmbeddedInRow) {
      row.height = IMAGE_ROW_HEIGHT_PT;
    } else {
      // Estimate comfortable height for wrapped text with vertical padding
      const maxLines = textHeaders.reduce((acc, _h, colIdx) => {
        const valStr = String(rowValues[colIdx] ?? "");
        const colW = Number(worksheet.columns[colIdx]?.width || 20);
        const lines = valStr.split("\n").reduce(
          (sum, segment) => sum + Math.max(1, Math.ceil(segment.length / Math.max(10, colW - 3))),
          0
        );
        return Math.max(acc, lines);
      }, 1);
      row.height = Math.max(30, Math.min(140, maxLines * 16 + 18));
    }

    row.eachCell((cell, colNumber) => {
      const isImageCol = colNumber > textHeaders.length;
      const isEmptyPhotoText = isImageCol && (cell.value === "Sin fotografía" || cell.value === "-" || cell.value === "Imagen no disponible");
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFFFFF" },
      };
      cell.font = {
        name: "Calibri",
        size: isImageCol ? 9 : 10,
        italic: isEmptyPhotoText,
        color: { argb: isEmptyPhotoText ? "FF64748B" : "FF000000" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
      };
      cell.border = thinBlackBorder;
    });

    // Embed actual images inside their respective cells
    for (let imgSlot = 0; imgSlot < imageHeaders.length; imgSlot++) {
      const prepared = rowPreparedImgs[imgSlot];
      if (!prepared) continue;

      const imageId = workbook.addImage({
        base64: prepared.base64,
        extension: prepared.extension,
      });

      const scale = Math.min(MAX_IMG_BOX_W / prepared.width, MAX_IMG_BOX_H / prepared.height);
      const drawW = Math.max(24, Math.round(prepared.width * scale));
      const drawH = Math.max(24, Math.round(prepared.height * scale));

      const colZeroIdx = textHeaders.length + imgSlot;
      const rowZeroIdx = idx + 1; // row 0 is header
      const offsetXFrac = Math.max(0.05, (CELL_WIDTH_PX - drawW) / 2 / CELL_WIDTH_PX);
      const offsetYFrac = Math.max(0.05, (CELL_HEIGHT_PX - drawH) / 2 / CELL_HEIGHT_PX);

      worksheet.addImage(imageId, {
        tl: {
          col: colZeroIdx + offsetXFrac,
          row: rowZeroIdx + offsetYFrac,
        },
        ext: {
          width: drawW,
          height: drawH,
        },
        editAs: "oneCell",
      });
    }
  }

  // Pad remaining visible grid rows with clean borders & centered formatting
  const minGridRows = 22;
  for (let extraIdx = cleanData.length; extraIdx < minGridRows; extraIdx++) {
    const emptyRow = worksheet.addRow(new Array(allHeaders.length).fill(""));
    emptyRow.height = 20;
    emptyRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFFFFF" },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
      };
      cell.border = thinBlackBorder;
    });
  }

  const finalFileName = `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const rawBuffer = await workbook.xlsx.writeBuffer();
  const arrayBuffer =
    rawBuffer instanceof ArrayBuffer
      ? rawBuffer
      : new Uint8Array(rawBuffer as any).buffer;

  // Trigger browser download
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = finalFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);

  showAppToast({
    title: "Descarga completada",
    detail: `Archivo "${finalFileName}" generado con éxito`,
    moduleLabel: (sheetName || fileName || "EXCEL").toUpperCase(),
    type: "success",
  });

  return { buffer: arrayBuffer, fileName: finalFileName };
}

/**
 * Uploads an Excel file buffer or blob to user's Google Drive via OAuth token.
 */
export async function uploadExcelToGoogleDrive(
  dataBuffer: ArrayBuffer,
  fileName: string,
  onProgress?: (msg: string) => void
): Promise<string> {
  const clientId = config.oAuthClientId;

  if (!clientId) {
    throw new Error("No OAuth Client ID configured for Google Drive.");
  }

  return new Promise((resolve, reject) => {
    const gWindow = window as any;

    if (!gWindow.google || !gWindow.google.accounts || !gWindow.google.accounts.oauth2) {
      reject(new Error("Google Identity Services script not available."));
      return;
    }

    onProgress?.("Solicitando autorización de Google Drive...");

    const tokenClient = gWindow.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.file",
      callback: async (tokenResponse: any) => {
        if (tokenResponse.error !== undefined) {
          reject(tokenResponse);
          return;
        }

        const accessToken = tokenResponse.access_token;
        onProgress?.("Subiendo archivo a Google Drive...");

        try {
          const metadata = {
            name: fileName,
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          };

          const boundary = "-------314159265358979323846";
          const delimiter = "\r\n--" + boundary + "\r\n";
          const close_delim = "\r\n--" + boundary + "--";

          const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

          const uint8Array = new Uint8Array(dataBuffer);
          let binary = "";
          for (let i = 0; i < uint8Array.byteLength; i++) {
            binary += String.fromCharCode(uint8Array[i]);
          }
          const base64Data = btoa(binary);

          const multipartRequestBody =
            delimiter +
            "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
            JSON.stringify(metadata) +
            delimiter +
            "Content-Type: " +
            contentType +
            "\r\n" +
            "Content-Transfer-Encoding: base64\r\n\r\n" +
            base64Data +
            close_delim;

          const response = await fetch(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": `multipart/related; boundary=${boundary}`,
              },
              body: multipartRequestBody,
            }
          );

          const result = await response.json();
          if (result.id) {
            onProgress?.("¡Archivo subido exitosamente a Google Drive!");
            showAppToast({
              title: "Subido a Google Drive",
              detail: `Archivo "${fileName}" guardado en la nube`,
              moduleLabel: "GOOGLE DRIVE",
              type: "success",
            });
            resolve(result.id);
          } else {
            throw new Error(result.error?.message || "Error al subir a Google Drive");
          }
        } catch (err: any) {
          reject(err);
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: "" });
  });
}

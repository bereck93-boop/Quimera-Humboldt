export const MONTH_NAMES_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

export const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic"
];

/**
 * Extrae { day, month, year } (mes 1-12) desde diversos formatos de fecha
 */
export const extractDateComponents = (dateVal: any): { day: number; month: number; year: number } | null => {
  if (!dateVal) return null;

  if (typeof dateVal === "number" && !isNaN(dateVal) && dateVal > 0) {
    const d = new Date(dateVal);
    return {
      day: d.getDate(),
      month: d.getMonth() + 1,
      year: d.getFullYear(),
    };
  }

  if (dateVal && typeof dateVal.toDate === "function") {
    const d = dateVal.toDate();
    return {
      day: d.getDate(),
      month: d.getMonth() + 1,
      year: d.getFullYear(),
    };
  }

  if (dateVal && typeof dateVal.seconds === "number") {
    const d = new Date(dateVal.seconds * 1000);
    return {
      day: d.getDate(),
      month: d.getMonth() + 1,
      year: d.getFullYear(),
    };
  }

  if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
    return {
      day: dateVal.getDate(),
      month: dateVal.getMonth() + 1,
      year: dateVal.getFullYear(),
    };
  }

  const str = String(dateVal).trim();
  if (!str) return null;

  // 1. Formato con barra: "DD/MM/YYYY, HH:MM:SS" o "DD/MM/YYYY" o "YYYY/MM/DD"
  if (str.includes("/")) {
    const firstPart = str.split(",")[0].trim().split(" ")[0].trim();
    const parts = firstPart.split("/").map((p) => parseInt(p, 10));
    if (parts.length === 3 && parts.every((p) => !isNaN(p))) {
      if (parts[0] > 1000) {
        return { year: parts[0], month: parts[1], day: parts[2] };
      }
      return { day: parts[0], month: parts[1], year: parts[2] };
    }
  }

  // 2. Formato con guión: "YYYY-MM-DD..." o "DD-MM-YYYY"
  if (str.includes("-")) {
    const firstPart = str.split("T")[0].split(" ")[0].trim();
    const parts = firstPart.split("-").map((p) => parseInt(p, 10));
    if (parts.length === 3 && parts.every((p) => !isNaN(p))) {
      if (parts[0] > 1000) {
        return { year: parts[0], month: parts[1], day: parts[2] };
      }
      return { day: parts[0], month: parts[1], year: parts[2] };
    }
  }

  // 3. Formato en texto español: ej. "14 de octubre de 2026", "14 oct 2026"
  const lower = str.toLowerCase();
  for (let m = 0; m < 12; m++) {
    const longName = MONTH_NAMES_ES[m].toLowerCase();
    const shortName = MONTH_SHORT_ES[m];
    if (lower.includes(longName) || lower.includes(shortName)) {
      const yearMatch = str.match(/\b(19|20)\d{2}\b/);
      const dayMatch = str.match(/\b([12]\d|3[01]|0?[1-9])\b/);
      if (yearMatch && dayMatch) {
        return {
          day: parseInt(dayMatch[0], 10),
          month: m + 1,
          year: parseInt(yearMatch[0], 10),
        };
      }
    }
  }

  // Fallback Date parse
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return {
      day: parsed.getDate(),
      month: parsed.getMonth() + 1,
      year: parsed.getFullYear(),
    };
  }

  return null;
};

/**
 * Comprueba si un registro coincide con el filtro de fecha temporal.
 * Admite:
 * - "all" -> todos los registros
 * - "YYYY-MM" -> todo el mes
 * - "YYYY-MM-DD" -> día específico
 * - "YYYY-MM:14,15,20" -> varios días seleccionados del mes
 */
export const matchDateFilter = (
  dateVal: any,
  filterStr: string | undefined | null,
  fallbackDateVal?: any
): boolean => {
  if (!filterStr || filterStr === "all") return true;

  const dateComp = extractDateComponents(dateVal) || (fallbackDateVal ? extractDateComponents(fallbackDateVal) : null);
  if (!dateComp) return false;

  // Formato varios días: "YYYY-MM:1,2,14,31"
  if (filterStr.includes(":")) {
    const [yearMonth, daysPart] = filterStr.split(":");
    const [yearStr, monthStr] = yearMonth.split("-");
    const targetYear = parseInt(yearStr, 10);
    const targetMonth = parseInt(monthStr, 10);

    if (dateComp.year !== targetYear || dateComp.month !== targetMonth) {
      return false;
    }

    if (daysPart === "all") return true;

    const days = daysPart.split(",").map((d) => parseInt(d.trim(), 10));
    return days.includes(dateComp.day);
  }

  // Formato un solo día: "YYYY-MM-DD"
  if (filterStr.length === 10 && filterStr.split("-").length === 3) {
    const [yearStr, monthStr, dayStr] = filterStr.split("-");
    const targetYear = parseInt(yearStr, 10);
    const targetMonth = parseInt(monthStr, 10);
    const targetDay = parseInt(dayStr, 10);

    return (
      dateComp.year === targetYear &&
      dateComp.month === targetMonth &&
      dateComp.day === targetDay
    );
  }

  // Formato mes completo: "YYYY-MM"
  if (filterStr.includes("-")) {
    const [yearStr, monthStr] = filterStr.split("-");
    const targetYear = parseInt(yearStr, 10);
    const targetMonth = parseInt(monthStr, 10);

    return dateComp.year === targetYear && dateComp.month === targetMonth;
  }

  return true;
};

export const formatMonthSpanish = (monthStr: string | undefined | null) => {
  if (!monthStr || monthStr === "all") return "TODO EL HISTORIAL";

  // Formato varios días: "YYYY-MM:14,15"
  if (monthStr.includes(":")) {
    const [yearMonth, daysPart] = monthStr.split(":");
    const [year, month] = yearMonth.split("-");
    const mNum = parseInt(month, 10) - 1;
    const monthName = MONTH_NAMES_ES[mNum] || month;

    if (daysPart === "all") {
      return monthName;
    }

    const daysList = daysPart.split(",").map((d) => d.trim()).filter(Boolean);
    if (daysList.length === 1) {
      const dayStr = String(daysList[0]).padStart(2, "0");
      return `${dayStr} de ${monthName}`;
    }
    return `${monthName} (DÍAS: ${daysList.join(", ")})`;
  }

  // Check if it's a full date (YYYY-MM-DD)
  if (monthStr.length === 10 && monthStr.split("-").length === 3) {
    const [year, month, day] = monthStr.split("-");
    const dayStr = String(day).padStart(2, "0");
    const mNum = parseInt(month, 10) - 1;
    const monthName = MONTH_NAMES_ES[mNum] || month;
    return `${dayStr} de ${monthName}`;
  }

  const [year, month] = monthStr.split("-");
  const mNum = parseInt(month, 10) - 1;
  return MONTH_NAMES_ES[mNum] || month;
};

export const formatDateTime = (dateVal: any = new Date()): string => {
  let d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (isNaN(d.getTime())) d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year}, ${hours}:${minutes}`;
};


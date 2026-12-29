/**
 * Utilidades de búsqueda universal y normalización de texto.
 */

export const normalizeSearchText = (text: any): string => {
  if (text === null || text === undefined) return "";
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
};

/**
 * Evalúa si un registro coincide con el término de búsqueda a través de cualquiera
 * de sus propiedades (nombre, cargo, departamento, cédula, serial, código, estatus, etc.)
 */
export const matchesSearchTerm = (item: Record<string, any>, searchTerm: string): boolean => {
  const cleanTerm = normalizeSearchText(searchTerm);
  if (!cleanTerm) return true;

  // Buscar en todas las propiedades del objeto (cadenas y números)
  return Object.entries(item).some(([key, val]) => {
    // Omitir campos binarios o no representativos
    if (key === "fotoUrl" || key === "id" || key === "timestamp") return false;
    if (typeof val === "string" || typeof val === "number") {
      return normalizeSearchText(val).includes(cleanTerm);
    }
    return false;
  });
};

export const cleanCedulaDigits = (val?: string): string =>
  (val || "").replace(/\D/g, "").replace(/^0+/, "");

export const isSameCedula = (a?: string, b?: string): boolean => {
  const dA = cleanCedulaDigits(a);
  const dB = cleanCedulaDigits(b);
  return dA.length >= 5 && dB.length >= 5 && dA === dB;
};

export const isNearlySameCedula = (a?: string, b?: string): boolean => {
  const dA = cleanCedulaDigits(a);
  const dB = cleanCedulaDigits(b);
  if (dA.length < 5 || dB.length < 5) return false;
  if (dA === dB) return true;
  if (dA.length !== dB.length) return false;
  let diffs = 0;
  for (let i = 0; i < dA.length; i++) {
    if (dA[i] !== dB[i]) {
      diffs++;
      if (diffs > 1) return false;
    }
  }
  return true;
};

const NAME_STOP_WORDS = new Set(["de", "del", "la", "las", "los", "y"]);

export const getSignificantNameTokens = (name?: string): string[] =>
  normalizeSearchText(name)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !NAME_STOP_WORDS.has(tok));

export const isSamePersonName = (nameA?: string, nameB?: string): boolean => {
  const normA = normalizeSearchText(nameA).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const normB = normalizeSearchText(nameB).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const tokensA = getSignificantNameTokens(normA);
  const tokensB = getSignificantNameTokens(normB);
  if (tokensA.length < 2 || tokensB.length < 2) return false;

  const [shorter, longer] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const longerSet = new Set(longer);
  return shorter.every((tok) => longerSet.has(tok));
};

export const isSamePerson = (
  a: { nombre?: string; cedula?: string },
  b: { nombre?: string; cedula?: string },
  options?: { allowOneDigitOcrDiff?: boolean }
): boolean => {
  const dA = cleanCedulaDigits(a.cedula);
  const dB = cleanCedulaDigits(b.cedula);
  if (dA.length >= 5 && dB.length >= 5) {
    if (dA === dB) return true;
    if (options?.allowOneDigitOcrDiff && isNearlySameCedula(dA, dB) && isSamePersonName(a.nombre, b.nombre)) {
      return true;
    }
    return false;
  }
  return isSamePersonName(a.nombre, b.nombre);
};

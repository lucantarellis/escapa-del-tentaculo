export interface CsvRow { line: number; values: Record<string, string> }

/** CSV con comillas, separador coma o punto y coma (Excel en español) y BOM. */
export function parseCsv(input: string): CsvRow[] {
  const text = input.replace(/^\uFEFF/, "");
  const header = text.slice(0, text.search(/\r?\n|$/));
  const separator = (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ";" : ",";
  const records: { line: number; cells: string[] }[] = [];
  let cell = "", cells: string[] = [], quoted = false, line = 1, start = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) records.push({ line: start, cells });
    cell = "";
    cells = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line++; cell += ch; }
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === separator) { cells.push(cell); cell = ""; }
    else if (ch === "\n") { endRow(); line++; start = line; }
    else if (ch !== "\r") cell += ch;
  }
  endRow();
  const [head, ...rows] = records;
  if (!head) return [];
  const keys = head.cells.map((h) => h.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_"));
  return rows.map((r) => ({ line: r.line, values: Object.fromEntries(keys.map((k, i) => [k, (r.cells[i] ?? "").trim()])) }));
}

/** "12.450", "12,5", "3.2K", "85%". Vacío es sin dato, nunca cero. */
export function parseLooseNumber(raw: string | undefined): number | null {
  const m = (raw ?? "").trim().replace(/%$/, "").match(/^(\d[\d.,]*)\s*([kKmM])?$/);
  if (!m) return null;
  let digits = m[1];
  const suffix = m[2]?.toLowerCase();
  if (!suffix && /^\d{1,3}([.,]\d{3})+$/.test(digits)) digits = digits.replace(/[.,]/g, "");
  else if (digits.includes(",") && digits.includes(".")) digits = digits.lastIndexOf(",") > digits.lastIndexOf(".") ? digits.replace(/\./g, "").replace(",", ".") : digits.replace(/,/g, "");
  else digits = digits.replace(",", ".");
  const value = Number(digits) * (suffix === "k" ? 1_000 : suffix === "m" ? 1_000_000 : 1);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

import Papa from "papaparse";

/** Saves rows as a CSV file. Values a spreadsheet would run as a formula are made plain text. */
export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const safe = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v])
    )
  );
  const blob = new Blob(["\ufeff" + Papa.unparse(safe)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Loads every page of a list, for exports. */
export async function fetchAllRows<T>(page: (limit: number, offset: number) => Promise<{ total: number; rows: T[] }>, size: number): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { total, rows } = await page(size, all.length);
    all.push(...rows);
    if (rows.length === 0 || all.length >= total) return all;
  }
}

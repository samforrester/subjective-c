import Papa from "papaparse";

const number = (raw, integer = false) => {
  if (!raw) return null;
  if (!(integer ? /^-?\d{1,7}$/ : /^\d{1,7}(\.\d{1,2})?$/).test(raw))
    throw Error("Expected a decimal price or whole stock quantity.");
  return integer ? Number(raw) : Math.round(Number(raw) * 100);
};

export function catalog(text) {
  const parsed = Papa.parse(text, { delimiter: ",", skipEmptyLines: "greedy" });
  if (parsed.errors.length) throw Error(parsed.errors[0].message);
  const [head, ...lines] = parsed.data;
  const headers = head?.map((h) => h.trim().toLowerCase()) || [];
  const column = (...names) => headers.findIndex((h) => names.includes(h));
  const price = column("variant price", "price");
  const title = column("title");
  const handle = column("handle", "url handle");
  if ([price, title, handle].includes(-1))
    throw Error("Include Handle, Title and Variant Price in a Shopify product CSV.");
  const names = new Map();
  const rows = [];
  for (const [index, line] of lines.entries()) {
    try {
      if (line.length !== head.length) throw Error("Column count differs from the header.");
      const read = (...keys) => line[column(...keys)]?.trim() || "";
      const id = line[handle].trim();
      if (line[title].trim()) names.set(id, line[title].trim());
      if (!line[price].trim()) continue;
      if (!id || !names.has(id)) throw Error("Missing product handle or first variant title.");
      const options = [1, 2, 3]
        .map((i) => read("option" + i + " value"))
        .filter((v) => v && v !== "Default Title");
      rows.push({
        index,
        handle: id,
        name: names.get(id),
        options: options.join(" / "),
        sku: read("variant sku", "sku"),
        price: number(line[price].trim()),
        cost: number(read("cost per item")),
        stock: number(read("variant inventory qty", "inventory quantity"), true),
      });
    } catch (e) {
      throw Error("Row " + (index + 2) + ". " + e.message);
    }
  }
  if (!rows.length || rows.length > 10000) throw Error("Choose a file with 1–10,000 priced variants.");
  return { head, lines, price, rows };
}

// Plan from the original price every time so repeated previews never compound.
export function plan(rows, { discount, margin, target }) {
  for (const [n, max] of [
    [discount, 100],
    [margin, 99],
    [target, 100000],
  ])
    if (!Number.isInteger(n) || n < 0 || n > max) throw Error("Invalid scenario.");
  return rows.map((row) => {
    const sale = Math.round((row.price * (100 - discount)) / 100);
    const floor = margin && row.cost !== null ? Math.ceil((row.cost * 100) / (100 - margin)) : 0;
    const unknown = margin > 0 && row.cost === null;
    const next = unknown ? row.price : Math.min(row.price, Math.max(floor, sale));
    const order = row.stock === null ? null : target ? Math.max(0, target - row.stock) : 0;
    return {
      ...row,
      next,
      order,
      reason: unknown ? "No cost" : floor > row.price ? "Below floor" : floor > sale ? "Floor applied" : "",
    };
  });
}

export function prices(data, changes) {
  const byIndex = new Map(changes.filter((r) => r.next !== r.price).map((r) => [r.index, r.next]));
  return Papa.unparse([
    data.head,
    ...data.lines.map((line, i) => {
      if (!byIndex.has(i)) return line;
      const updated = line.slice();
      updated[data.price] = (byIndex.get(i) / 100).toFixed(2);
      return updated;
    }),
  ]);
}

export function orders(rows) {
  return Papa.unparse(
    [
      ["Handle", "SKU", "Title", "Variant", "On hand", "Order units", "Unit cost"],
      ...rows
        .filter((r) => r.order > 0)
        .map((r) => [
          r.handle,
          r.sku,
          r.name,
          r.options,
          r.stock,
          r.order,
          r.cost === null ? "" : (r.cost / 100).toFixed(2),
        ]),
    ],
    { escapeFormulae: true },
  );
}

// Allocate one unit per variant per pass, emptiest shelves first. Stop at the
// target or budget. Unknown costs cannot participate in a cash-limited order.
export function allocate(rows, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw Error("Invalid purchasing budget.");
  const queue = rows
    .map((r) => ({ ...r, requested: r.order, order: r.order === null ? null : 0 }))
    .filter((r) => r.requested > 0 && r.cost !== null)
    .sort((a, b) => a.stock - b.stock || a.index - b.index);
  const amounts = new Map();
  for (const row of queue) if (row.cost === 0) amounts.set(row.index, row.requested);
  let active = queue.filter((r) => r.cost > 0);
  while (active.length) {
    const pass = active.reduce((n, r) => n + r.cost, 0);
    const rounds = Math.min(
      Math.floor(budget / pass),
      active.reduce((n, r) => Math.min(n, r.requested - r.order), Infinity),
    );
    for (const r of active) {
      const n = rounds || (r.cost <= budget ? 1 : 0);
      r.order += n;
      budget -= n * r.cost;
      amounts.set(r.index, r.order);
    }
    active = active.filter((r) => r.order < r.requested && r.cost <= budget);
  }
  return rows.map((r) => ({ ...r, order: r.order === null ? null : amounts.get(r.index) || 0 }));
}

// Use the last reported date as the end of a portable 56-day window.
// Resolve to internal IDs only after the complete input validates.
export function dailySales(text, rows) {
  const parsed = Papa.parse(text, { delimiter: ",", skipEmptyLines: "greedy" });
  const [head, ...lines] = parsed.data;
  const fields = head?.map((s) => s.trim().toLowerCase()) ?? [];
  if (
    parsed.errors.length ||
    !lines.length ||
    !["date", "sku", "units"].every((k) => fields.filter((f) => f === k).length === 1)
  )
    throw Error("Use a daily CSV with Date, SKU, Units and at least one data row.");
  const map = new Map();
  for (const r of rows) {
    const sku = r.sku.trim();
    if (sku) map.set(sku, map.has(sku) ? null : (r.id ?? r.index));
  }
  let end = -Infinity;
  const day = 86400000;
  const sales = lines.map((line, i) => {
    const read = (key) => line[fields.indexOf(key)]?.trim() ?? "";
    const raw = read("date"),
      date = Date.parse(raw),
      id = map.get(read("sku"));
    if (
      line.length !== head.length ||
      !/^\d{4}-\d\d-\d\d$/.test(raw) ||
      !Number.isFinite(date) ||
      new Date(date).toISOString().slice(0, 10) !== raw
    )
      throw Error("Row " + (i + 2) + ". Use YYYY-MM-DD and match the header.");
    if (id == null) throw Error("Row " + (i + 2) + ". SKU is unknown or ambiguous.");
    if (!/^\d{1,6}$/.test(read("units")))
      throw Error("Row " + (i + 2) + ". Units must be a nonnegative integer up to 999999.");
    end = Math.max(end, date);
    return { id, date, units: Number(read("units")) };
  });
  const series = new Map();
  for (const { id, date, units } of sales) {
    const index = 55 - (end - date) / day;
    if (index < 0) continue;
    if (!series.has(id)) series.set(id, Array(56).fill(0));
    const bucket = series.get(id);
    bucket[index] += units;
    if (bucket[index] > 999999) throw Error("Daily total exceeds 999999 units.");
  }
  return { series, end: new Date(end).toISOString().slice(0, 10) };
}

import { buildProduct, briefs } from "../product.js";

export const stock = [
  ["Studio headphones", "Audio", "249"],
  ["Instant camera", "Photo", "119"],
  ["Running shoes", "Sport", "145"],
  ["Day watch", "Watches", "185"],
  ["Mirrorless camera", "Photo", "899"],
  ["Trail sneakers", "Sport", "160"],
];
export const catalog =
  "# Inventory\nA product catalog. Create, search, filter and sort products.\n\n## Records\n" +
  stock.map(([name]) => "- " + name).join("\n");
export const templates = [catalog, ...briefs];
export const systems = [
  {
    id: "focus",
    name: "Apple",
    title: "Grouped list",
    width: 352,
    device: "iPhone",
    source: "Human Interface Guidelines",
  },
  {
    id: "guided",
    name: "Figma",
    title: "Product cards",
    width: 432,
    device: "Tablet",
    source: "Simple Design System",
  },
  { id: "expert", name: "Vercel", title: "Data table", width: 464, device: "Desktop", source: "Geist" },
];

export function documentFor(source) {
  const product = buildProduct(source);
  const rows = product.items.map(({ id, name, saved }) => {
    const photo = stock.findIndex((row) => row[0] === name);
    return { id, name, saved, photo, detail: stock[photo]?.[1] || "", amount: stock[photo]?.[2] || "" };
  });
  return { source, rows };
}

export function updateRow(doc, item) {
  const name = item.name.trim(),
    amount = item.amount.trim();
  if (!name || name.length > 80 || item.detail.length > 100)
    throw new Error("Enter a name of 1–80 characters and a detail of up to 100.");
  if (amount && !/^\d{1,9}(\.\d{1,2})?$/.test(amount))
    throw new Error("Use a nonnegative amount with up to two decimal places.");
  const rows = doc.rows.slice();
  const index = rows.findIndex((row) => row.id === item.id);
  if (index < 0 && (item.id !== null || rows.length >= 50))
    throw new Error("A document supports up to 50 records.");
  const row = { ...item, name, amount, detail: item.detail.trim() };
  if (index < 0) rows.unshift({ ...row, id: Math.max(-1, ...rows.map((r) => r.id)) + 1 });
  else rows[index] = row;
  return { ...doc, rows };
}

export function historyFor(initial) {
  let present = initial;
  const past = [],
    future = [];
  return {
    get doc() {
      return present;
    },
    get canUndo() {
      return !!past.length;
    },
    get canRedo() {
      return !!future.length;
    },
    commit(next) {
      past.push(present);
      if (past.length > 30) past.shift();
      present = next;
      future.length = 0;
    },
    undo() {
      if (past.length) {
        future.push(present);
        present = past.pop();
      }
    },
    redo() {
      if (future.length) {
        past.push(present);
        present = future.pop();
      }
    },
  };
}

export function selectRows(rows, { query, mode, order }) {
  const text = query.trim().toLowerCase();
  const result = rows.filter(
    (row) =>
      (mode !== "saved" || row.saved) &&
      [row.name, row.detail, row.amount].some((value) => value.toLowerCase().includes(text)),
  );
  if (order === "name") result.sort((a, b) => a.name.localeCompare(b.name));
  if (order === "price")
    result.sort(
      (a, b) => (a.amount === "" ? Infinity : +a.amount) - (b.amount === "" ? Infinity : +b.amount),
    );
  return result;
}

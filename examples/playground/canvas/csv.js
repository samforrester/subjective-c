import Papa from "papaparse";
import { updateRow } from "./model.js";

export const fields = {
  name: ["name", "title", "item", "product", "task"],
  detail: ["detail", "description", "category", "notes", "status"],
  amount: ["amount", "amount (usd)", "cost", "price", "usd", "value"],
  saved: ["saved", "favorite", "starred"],
};
export function parseSheet(text) {
  const result = Papa.parse(text, { delimiter: ",", skipEmptyLines: "greedy", preview: 52 });
  if (result.errors.length) throw new Error(result.errors[0].message);
  const [headers, ...records] = result.data;
  if (!headers || !records.length || records.length > 50)
    throw new Error("Include headers and 1–50 data rows.");
  if (headers.length > 64 || records.some((row) => row.length !== headers.length))
    throw new Error("Use the same number of columns (up to 64) in every row.");
  const mapping = Object.fromEntries(
    Object.entries(fields).map(([key, aliases]) => [
      key,
      headers.findIndex((h) => aliases.includes(h.trim().toLowerCase())),
    ]),
  );
  if (mapping.name < 0) mapping.name = 0;
  return { headers, records, mapping };
}

export function sheetDocument({ headers, records }, mapping, title) {
  const used = Object.values(mapping).filter((value) => value >= 0);
  if (
    mapping.name < 0 ||
    used.some((i) => !Number.isInteger(i) || i >= headers.length) ||
    new Set(used).size !== used.length
  )
    throw new Error("Choose a separate column for each field.");
  const rows = records.map((cells, id) => {
    try {
      const value = (key) => cells[mapping[key]]?.trim() || "";
      const amount = value("amount").replace(/^\$\s*/, "");
      if (amount.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(amount))
        throw new Error("Check the USD amount.");
      const saved = value("saved").toLowerCase();
      if (!["", "yes", "no", "true", "false", "1", "0"].includes(saved))
        throw new Error("Use true, false, yes, no, 1 or 0 for Saved.");
      const row = {
        id: null,
        name: value("name"),
        detail: value("detail"),
        amount: amount.replaceAll(",", ""),
        saved: ["1", "yes", "true"].includes(saved),
        photo: -1,
      };
      return { ...updateRow({ rows: [] }, row).rows[0], id };
    } catch (error) {
      throw new Error("Row " + (id + 2) + ": " + error.message);
    }
  });
  const name =
    title
      .replace(/[\r\n#]/g, " ")
      .trim()
      .slice(0, 64) || "Imported";
  return { source: "# " + name + "\nCreate, search, filter and sort items.", rows };
}
export function exportSheet(rows) {
  return Papa.unparse(
    { fields: Object.keys(fields), data: rows.map((row) => Object.keys(fields).map((key) => row[key])) },
    { escapeFormulae: /^[\s]*[=+@-]|^[\t\r]/ },
  );
}

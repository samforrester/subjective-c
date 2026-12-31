import { documentFor, stock, systems, updateRow } from "./model.js";

const schema = "subjective-c/workspace@1";
export const maxPages = 40;
export const maxBytes = 4 * 1024 * 1024;
const key = "subjective-c:canvas:workspace:v1";

function check(condition, message = "Invalid workspace file.") {
  if (!condition) throw new Error(message);
}

// Read plain data only. Never insert imported HTML into the document.
function readPage(page) {
  check(typeof page?.source === "string" && page.source.length <= 4096);
  documentFor(page.source);
  check(Array.isArray(page.rows) && page.rows.length <= 50);
  const ids = new Set();
  const rows = page.rows.map(({ id, name, detail, amount, saved, photo }) => {
    check(Number.isSafeInteger(id) && id >= 0 && id < 1e9 && !ids.has(id), "Invalid or duplicate record ID.");
    ids.add(id);
    check(typeof name === "string" && typeof detail === "string" && typeof amount === "string");
    check(typeof saved === "boolean" && Number.isInteger(photo) && photo >= -1 && photo < stock.length);
    const row = { id, name, detail, amount, saved, photo };
    return updateRow({ rows: [row] }, row).rows[0];
  });
  return { source: page.source, rows };
}

export function encodeWorkspace(pages, active, selected) {
  check(pages.length > 0 && pages.length <= maxPages);
  const serialized = JSON.stringify({ schema, pages, active, selected });
  check(new Blob([serialized]).size <= maxBytes, "Workspace exceeds 4 MB.");
  return serialized;
}

export function decodeWorkspace(text) {
  check(typeof text === "string" && new Blob([text]).size <= maxBytes, "File exceeds 4 MB.");
  const snapshot = text.match(/<script id="snapshot" type="application\/json">([^<]*)<\/script>/);
  const raw = JSON.parse(snapshot ? snapshot[1] : text);
  const data = snapshot ? { schema, pages: [raw.doc], active: 0, selected: raw.selected } : raw;
  check(data?.schema === schema, "Choose a Subjective C workspace or exported app.");
  check(Array.isArray(data.pages) && data.pages.length > 0 && data.pages.length <= maxPages);
  check(Number.isInteger(data.active) && data.active >= 0 && data.active < data.pages.length);
  check(Number.isInteger(data.selected) && data.selected >= 0 && data.selected < systems.length);
  return { pages: data.pages.map(readPage), active: data.active, selected: data.selected };
}

// Keep a stale tab from silently overwriting a more recent save.
export function localWorkspace(storage) {
  let last = storage.getItem(key);
  return {
    get enabled() {
      return last !== null;
    },
    read() {
      return last === null ? null : decodeWorkspace(last);
    },
    write(serialized) {
      if (storage.getItem(key) !== last)
        throw new Error("Another tab changed this workspace. Download your copy before reloading.");
      if (serialized === last) return;
      if (serialized === null) storage.removeItem(key);
      else storage.setItem(key, serialized);
      last = serialized;
    },
  };
}

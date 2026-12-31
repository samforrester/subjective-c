import { escapeHtml as esc } from "../browser.js";

function icon(name) {
  const path = name === "Star" ? "M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z" : "M8 5l7 7-7 7";
  return `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
const price = (row) =>
  row.amount == null || row.amount === ""
    ? ""
    : "$" + Number(row.amount).toLocaleString("en-US", { maximumFractionDigits: 2 });
const detail = (row) => esc(price(row) || row.detail);
const photo = (row) =>
  row.image
    ? `<img class="image image-aspect-ratio-4-3 image-size-fill image-variant-rounded" alt="" src="${esc(row.image)}">`
    : `<span class="initial">${esc(row.name.charAt(0))}</span>`;
const flag = (row) =>
  `<button type="button" class="flag" aria-pressed="${Boolean(row.saved)}" aria-label="Save ${esc(row.name)}" data-do="save:${row.id}">${icon("Star", 16)}</button>`;

function list(rows) {
  return `<div class="group">${rows.map((row) => `<button type="button" data-do="edit:${row.id}"><span>${esc(row.name)}</span><span>${detail(row)}</span>${icon("ChevronRight", 16)}</button>`).join("")}</div>`;
}
function cards(rows) {
  return `<div class="grid">${rows
    .map(
      (row) => `<article class="card card-direction-vertical card-variant-stroke card-align-start">
 <div class="card-asset">${photo(row)}</div>
 <div class="caption"><span class="text-body-strong">${esc(row.name)}</span><span class="text-body-small">${detail(row)}</span></div>
 <button type="button" aria-label="Open ${esc(row.name)}" class="card-interaction" data-do="edit:${row.id}"></button>
 ${flag(row)}</article>`,
    )
    .join("")}</div>`;
}
function table(rows) {
  return `<table><thead><tr><th>Name</th><th>Detail</th><th>USD</th><th><span class="sr-only">Saved</span></th></tr></thead><tbody>${rows
    .map(
      (row) => `<tr>
 <td><button type="button" data-do="edit:${row.id}">${photo(row)}<span>${esc(row.name)}</span></button></td>
 <td>${esc(row.detail) || "—"}</td><td>${price(row) || "—"}</td><td>${flag(row)}</td></tr>`,
    )
    .join("")}</tbody></table>`;
}

// The plan selects the renderer. Only application-owned handlers may enact a request.
export function renderSystemCollection(plan, rows) {
  const slot = plan?.slots?.collection;
  const renderer = new Map([
    ["grid", cards],
    ["rows", list],
    ["table", table],
  ]).get(slot?.variant);
  if (!renderer || slot.componentId !== "collection-" + slot.variant)
    throw new TypeError("Unsupported collection slot.");
  const ids = new Set();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || row.id < 0 || ids.has(row.id) || typeof row.name !== "string")
      throw new TypeError("Expected unique nonnegative integer IDs and text names.");
    ids.add(row.id);
  }
  const body = rows.length ? renderer(rows) : '<p class="empty">No matching records</p>';
  return `<div class="sc-system ${slot.variant === "table" ? "expert" : slot.variant === "grid" ? "cards" : "rows"}">${body}</div>`;
}

import { renderSystemCollection } from "@subjective-c/runtime/systems";
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  Star,
  Plus,
  Search,
  PanelLeft,
  PanelRight,
  MousePointer2,
  Hand,
  Frame,
  CodeXml,
  Play,
  Download,
  Undo2,
  Redo2,
  Minus,
  Maximize,
  Layers,
  Settings2,
  Command,
  ChevronDown,
  FileText,
  Table2,
  LayoutGrid,
  Smartphone,
  Square,
  Ellipsis,
  SlidersHorizontal,
  X,
  PanelTop,
  Menu,
  Box,
  ExternalLink,
} from "lucide";
import headphones from "./photos/1505740420928-5e560c06d30e.jpg";
import instant from "./photos/1526170375885-4d8ecf77b99f.jpg";
import shoes from "./photos/1542291026-7eec264c27ff.jpg";
import watch from "./photos/1523275335684-37898b6baf30.jpg";
import camera from "./photos/1516035069371-29a1b244cc32.jpg";
import sneakers from "./photos/1491553895911-0055eca6402d.jpg";
const photos = [headphones, instant, shoes, watch, camera, sneakers];
const icons = {
  ArrowUpDown,
  Check,
  ChevronRight,
  Star,
  Plus,
  Search,
  PanelLeft,
  PanelRight,
  MousePointer2,
  Hand,
  Frame,
  CodeXml,
  Play,
  Download,
  Undo2,
  Redo2,
  Minus,
  Maximize,
  Layers,
  Settings2,
  Command,
  ChevronDown,
  FileText,
  Table2,
  LayoutGrid,
  Smartphone,
  Square,
  Ellipsis,
  SlidersHorizontal,
  X,
  PanelTop,
  Menu,
  Box,
  ExternalLink,
};
export const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function icon(name, size = 16) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[
    name
  ]
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ")}/>`,
    )
    .join("")}</svg>`;
}
export const tool = (id, label, symbol, extra = "") =>
  `<button data-do="${id}" title="${label}" aria-label="${label}" ${extra}>${icon(symbol, 17)}</button>`;
export function collection(system, product, rows) {
  const { plan } = product.panels.find((panel) => panel.view.id === system.id);
  return renderSystemCollection(
    plan,
    rows.map((row) => ({ ...row, image: photos[row.photo] })),
  );
}
export function surface(system, product, view, rows) {
  const apple = system.id === "focus",
    figma = system.id === "guided";
  const has = (kind) => product.supported.some((c) => c.kind === kind);
  const add = product.supported.find((c) => c.kind === "create");
  const search = has("search")
    ? `<label class="search">${icon("Search")}<input data-search aria-label="Search ${system.name}" placeholder="Search" value="${esc(view.query)}"></label>`
    : "";
  return `<div class="surface ${system.id}">
 <div class="head"><h2>${esc(product.manifest.name)}</h2>
 ${add ? `<button data-do="new" class="add ${figma ? "button button-size-small button-variant-primary" : ""}" aria-label="${esc(add.label)}">${icon("Plus", apple ? 24 : 16)}${apple ? "" : esc(add.label)}</button>` : ""}</div>
 <div class="tools">${search}
 ${has("filter") ? tool("filter", "Saved only", "Star", `aria-pressed="${view.mode === "saved"}"`) : ""}
 ${has("sort") ? tool("sort", "Sort records", "ArrowUpDown", `aria-pressed="${view.order !== "original"}"`) : ""}</div>
 <div class="results">${collection(system, product, rows)}</div></div>`;
}

import DOMPurify from "dompurify";
import { fields, parseSheet, sheetDocument, exportSheet } from "./csv.js";
import "@subjective-c/runtime/systems.css";
import { createViewMemory, recommendCollection } from "@subjective-c/core";
import { decodeWorkspace, encodeWorkspace, localWorkspace, maxBytes, maxPages } from "./project.js";
import "./workspace.css";
import { systems, templates, historyFor, documentFor, selectRows, updateRow } from "./model.js";
import { surface, collection, icon, tool, esc } from "./render.js";
import { buildProduct } from "../product.js";

const $ = (s) => document.querySelector(s);
const standalone = !!$("#snapshot");
function handoff() {
  if (new URLSearchParams(location.search).get("from") !== "playground") return null;
  const key = "subjective-c:handoff";
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    window.history.replaceState(null, "", "/canvas");
    if (!raw) return null;
    const { source, active, items } = JSON.parse(raw);
    const doc = documentFor(source);
    if (!Array.isArray(items) || items.length > 50) return null;
    doc.rows = items.map(({ name, saved }, id) => {
      if (typeof name !== "string" || name.length > 80) throw new Error("Invalid record");
      return { id, name, saved: !!saved, photo: -1, detail: "", amount: "" };
    });
    return {
      doc,
      selected: Math.max(
        0,
        systems.findIndex((s) => s.id === active),
      ),
    };
  } catch {
    return null;
  }
}
const initial = standalone ? JSON.parse($("#snapshot").textContent) : handoff();
let history = historyFor(initial?.doc || documentFor(templates[0]));
const pages = templates.map((source) =>
  source === history.doc.source ? history : historyFor(documentFor(source)),
);
if (!pages.includes(history)) pages.push(history);
const starters = initial ? [] : pages.slice();
let store,
  problem = "",
  restored;
if (!standalone && location.protocol !== "file:") {
  try {
    store = localWorkspace(localStorage);
    restored = store.read();
    if (restored) {
      pages.splice(0, pages.length, ...restored.pages.map(historyFor));
      if (initial) {
        if (pages.length < maxPages) pages.push(history);
        else {
          pages.splice(0, pages.length, history);
          problem = "Saved workspace full. Download this working copy separately. Reload to reopen saved pages.";
        }
      } else history = pages[restored.active];
    }
  } catch {
    problem = "Browser storage unavailable or unreadable. Download your workspace to keep changes.";
  }
}
function snapshot() {
  return encodeWorkspace(
    pages.map((p) => p.doc),
    pages.indexOf(history),
    selected,
  );
}
function sync() {
  if (store?.enabled && !problem) {
    try {
      store.write(snapshot());
    } catch (error) {
      problem = error.message;
    }
  }
}
function pageButtons() {
  return pages
    .map((page, i) => {
      const title = buildProduct(page.doc.source).manifest.name;
      return `<button class="page" aria-pressed="${page === history}" data-do="template:${i}">${esc(title)}</button>`;
    })
    .join("");
}
const view = { mode: "all", order: "original", query: "", ...initial?.view };
const narrow = matchMedia("(max-width: 800px)");
let selected = initial?.selected ?? restored?.selected ?? (narrow.matches ? 0 : 1),
  solo = standalone || narrow.matches,
  present = standalone,
  pan = false;
let zoom = 1,
  offset = [0, 0],
  product,
  drag;
const rows = () => selectRows(history.doc.rows, view);
let automatic = initial?.automatic === true;
let task = initial?.task || "browse";
let explanation = "";
function layoutMemory(goal, operation) {
  if (standalone || location.protocol === "file:") return null;
  try {
    const memory = createViewMemory(localStorage, "subjective-c:layout:v1:" + goal, systems.map(s => s.id));
    operation?.(memory);
    return memory.snapshot();
  } catch {
    return null;
  }
}
function recommend(goal = task) {
  const saved = layoutMemory(goal);
  if (saved?.preferred && innerWidth >= 740) {
    const index = systems.findIndex(s => s.id === saved.preferred);
    return { index, reason: systems[index].title + " is your most frequent choice for this task. " +
      saved.counts[saved.preferred] + " of " + Object.values(saved.counts).reduce((a,b)=>a+b,0) + " choices." };
  }
  const records = rows();
  const current = product.panels.find((panel) => panel.view.id === systems[selected].id).plan.slots.collection
    .variant;
  const decision = recommendCollection({
    width: innerWidth,
    count: records.length,
    images: records.filter((row) => row.photo >= 0).length,
    task: goal,
    current,
  });
  const panel = product.panels.find((p) => p.plan.slots.collection.variant === decision.form);
  return { index: systems.findIndex((s) => s.id === panel.view.id), reason: decision.reason };
}
function layoutOptions() {
  pop(
    "Presentation",
    `<div class="file-tools">
 <label>Task<select id="intent">
 <option value="browse">Browse</option>
 <option value="compare">Compare values</option>
 <option value="find">Find a record</option></select></label>
 <strong id="suggested"></strong><p id="why"></p>
 <button class="share" data-do="auto">Adapt to this task and window</button>
 <div id="learn"></div>
 <p>Or keep a specific layout</p>
 ${systems.map((s, i) => `<button class="wide" data-do="lock:${i}">${s.name} / ${s.title}</button>`).join("")}
 </div>`,
  );
  const intent = $("#intent");
  intent.value = task;
  intent.onchange = () => {
    const saved = layoutMemory(intent.value);
    const learn = $("#learn");
    learn.hidden = !saved;
    if(saved) {
      learn.innerHTML = `<button class="wide" id="consent-layout">${saved.enabled ? "Forget choices for this task" : "Remember layouts for this task"}</button>
        <p>${saved.enabled ? systems.map(s => s.name + " " + (saved.counts[s.id] || 0)).join(" · ") : "Optional, on this browser."} Auto uses your last ten explicit layout choices at widths of 740 px or more.</p>`;
      $("#consent-layout").onclick = () => {
        const result = layoutMemory(intent.value, m => saved.enabled ? m.forget() : m.enable());
        if (!result) learn.textContent = "Browser memory unavailable.";
        else { intent.onchange(); $("#consent-layout")?.focus(); }
      };
    }
    const choice = recommend(intent.value);
    $("#suggested").textContent =
      "Recommended · " + systems[choice.index].name + " / " + systems[choice.index].title;
    $("#why").textContent = choice.reason;
  };
  intent.onchange();
}
const root = $("#root");
const offline = location.protocol === "file:";
const activeSystem = () => systems[selected];
function frame(system, i) {
  return `<section data-index="${i}" aria-label="${system.name}" style="width:${system.width}px" class="frame ${selected === i ? "selected" : ""}">
 <button data-do="select:${i}" class="frameTitle">${icon("Frame", 13)} ${system.name} / ${system.title}</button>
 ${surface(system, product, view, rows())}</section>`;
}
function layer(system, i) {
  return `<button data-do="select:${i}" aria-pressed="${selected === i}" class="layer">${icon("Frame", 14)}${system.name}<span>${system.width}</span></button>${selected === i ? `<div class="tree">${product.panels.find((p) => p.view.id === system.id).plan.slots.collection.componentId.replace("collection-", "Collection / ")}<div>${history.doc.rows.map((row) => `<button data-do="edit:${row.id}">${icon("Square", 12)}<span>${esc(row.name)}</span></button>`).join("")}</div></div>` : ""}`;
}
function inspector() {
  const sys = activeSystem();
  const { plan, variant } = product.panels.find((p) => p.view.id === sys.id);
  return `<div class="section"><strong>Frame</strong>
 <select aria-label="Design system" id="system">${systems.map((s, i) => `<option value="${i}" ${i === selected ? "selected" : ""}>${s.name} / ${s.title}</option>`).join("")}</select>
 <div class="pair"><span>W　${sys.width}</span><span>H　600</span></div>
 <button data-do="solo" class="wide">${icon(solo ? "LayoutGrid" : "Maximize")} ${solo ? "Compare all" : "Focus frame"}</button></div>
 <div class="section"><strong>Content</strong>
 <label>Show<select id="mode" ${product.supported.some((c) => c.kind === "filter") ? "" : "disabled"}><option value="all">All records</option><option value="saved">Saved only</option></select></label>
 <label>Order<select id="order" ${product.supported.some((c) => c.kind === "sort") ? "" : "disabled"}><option value="original">Original</option><option value="name">Name</option><option value="price">Price</option></select></label>
 <button class="wide" data-do="brief">${icon("FileText")} Edit brief</button></div>
 <div class="section"><strong>Inspect</strong><dl><dt>System</dt><dd>${sys.name}</dd><dt>Context</dt><dd>${variant.context.experience}</dd><dt>Collection</dt><dd>${plan.slots.collection.variant}</dd><dt>Actions</dt><dd>${plan.reachableCapabilities.length}</dd></dl>
 <button class="wide" data-do="code">${icon("CodeXml")} View plan</button></div>
 <div class="section"><strong>Prototype</strong><button class="wide" data-do="layout">${icon("LayoutGrid")} Adaptive layout…</button></div>
 <div class="section"><strong>Export</strong><button data-do="export" class="wide">${icon("Download")} Download app</button></div>`;
}
function render() {
  product = buildProduct(history.doc.source);
  if (present && automatic) {
    const decision = recommend();
    selected = decision.index;
    explanation = decision.reason;
  }
  sync();
  const name = esc(product.manifest.name);
  root.className = (present ? "present " : "") + (solo ? "solo " : "") + (pan ? "pan" : "");
  const markup = `<aside class="left" aria-label="Pages and layers">
 <div class="top"><button data-do="menu" title="Main menu" aria-label="Main menu">${icon("Command", 19)}${icon("ChevronDown", 12)}</button>${tool("brief", "Edit product brief", "FileText")}</div>
 <button class="filename" data-do="brief">${name} ${icon("ChevronDown", 12)}</button><button class="sub local" data-do="files">${problem ? "Save paused" : store?.enabled ? "Saved in browser" : "Save workspace…"}</button>
 <div class="tabs"><button aria-pressed="true" data-do="menu">File</button><button data-do="brief">Source</button>${tool("find", "Find a record", "Search")}</div>
 <div class="pages"><div class="top"><strong>Pages</strong>${tool("add-page", "New from brief", "Plus")}</div>
 ${pageButtons()}</div>
 <div class="top"><strong>Layers</strong>${tool("solo", "Toggle frame isolation", "Layers")}</div>
 ${systems.map(layer).join("")}</aside>
 <main>${problem ? `<button class="warning" data-do="files">${esc(problem)}</button>` : ""}<h1 class="sr-only">${name} · Subjective C</h1><div id="plane">${systems.map((sys, i) => (solo && i !== selected ? "" : frame(sys, i))).join("")}</div>
 <div id="mobile">${tool("menu", "Workspace menu", "Menu")}<button data-do="cycle">${activeSystem().name} ${icon("ChevronDown", 12)}</button>${tool("brief", "Product brief", "FileText")}${tool("export", "Download HTML", "Download")}</div>
 <div class="dock" role="toolbar" aria-label="Canvas">
 ${tool("select", "Select (V)", "MousePointer2", `aria-pressed="${!pan}"`)}
 ${tool("hand", "Pan (H)", "Hand", `aria-pressed="${pan}"`)}<i></i>
 ${tool("undo", "Undo", "Undo2", history.canUndo ? "" : "disabled")}${tool("redo", "Redo", "Redo2", history.canRedo ? "" : "disabled")}<i></i>
 ${tool("out", "Zoom out", "Minus")}<button id="zoom" data-do="fit" title="Fit to canvas (Shift + 1)"></button>${tool("in", "Zoom in", "Plus")}
 <i></i>${tool("solo", "Focus or compare frames", "Frame")}${tool("code", "Inspect plan", "CodeXml")}</div></main>
 <aside class="right" aria-label="Design properties"><div class="top"><span class="avatar">SC</span>${tool("play", "Present selected frame", "Play")}<button class="share" data-do="export">Export</button></div>
 <div class="tabs"><button aria-pressed="true" data-do="fit">Design</button><button data-do="play">Prototype</button><button data-do="fit" id="pct"></button></div>
 ${inspector()}</aside>
 ${present && automatic ? `<button class="reason" data-do="layout">${esc(explanation)}</button>` : ""}
 <div class="pbar">${tool("exit", standalone ? "Edit in Canvas" : "Back to canvas", "PanelLeft")}<button data-do="cycle">${activeSystem().name} ${icon("ChevronDown", 12)}</button>
 <button data-do="layout" aria-pressed="${automatic}">Auto</button> ${tool("undo", "Undo change", "Undo2", history.canUndo ? "" : "disabled")}${tool("export", "Download current app", "Download")}</div>
 <dialog aria-labelledby="heading"><div class="top"><strong id="heading"></strong>${tool("close", "Close", "X")}</div><div id="dialog-body"></div></dialog>`;
  root.replaceChildren(DOMPurify.sanitize(markup, { RETURN_DOM_FRAGMENT: true }));
  $("#mode").value = view.mode;
  $("#order").value = view.order;
  $("#system").onchange = (e) => choose(+e.target.value);
  for (const id of ["mode", "order"])
    $("#" + id).onchange = (e) => {
      view[id] = e.target.value;
      render();
    };
  transform();
}
function transform() {
  const plane = $("#plane");
  plane.style.transform = `translate(-50%,-50%) translate(${offset[0]}px,${offset[1]}px) scale(${zoom})`;
  $("#zoom").textContent = $("#pct").textContent = Math.round(zoom * 100) + "%";
}
function fit() {
  const main = $("main"),
    plane = $("#plane");
  zoom = Math.max(
    0.16,
    Math.min(1.2, (main.clientWidth - 56) / plane.offsetWidth, (main.clientHeight - 156) / 600),
  );
  offset = [0, 0];
  transform();
}
function choose(i) {
  selected = i;
  render();
  fit();
}
function change(next) {
  history.commit(next);
  render();
}
function pop(title, body) {
  $("#heading").textContent = title;
  $("#dialog-body").innerHTML = body;
  $("dialog").showModal();
}
function edit(id) {
  const row = history.doc.rows.find((r) => r.id === id) || {
    id: null,
    name: "",
    detail: "",
    amount: "",
    saved: false,
    photo: -1,
  };
  pop(
    row.id === null ? "New record" : "Edit record",
    `<form id="edit"><label>Name<input required autofocus name="name" maxlength="80" value="${esc(row.name)}"></label><label>Detail<input name="detail" maxlength="100" value="${esc(row.detail)}"></label><label>Amount (USD)<input name="amount" inputmode="decimal" value="${esc(row.amount)}"></label>
 <label class="check"><input type="checkbox" name="saved" ${row.saved ? "checked" : ""}> Saved</label>
 <p role="alert"></p><div class="actions">${row.id !== null ? '<button type="button" data-do="delete:' + row.id + '">Delete</button>' : ""}<button class="share">Save changes</button></div></form>`,
  );
  $("#edit").onsubmit = (e) => {
    e.preventDefault();
    try {
      const values = Object.fromEntries(new FormData(e.target));
      const next = updateRow(history.doc, { ...row, ...values, saved: !!values.saved });
      if (row.id === null) Object.assign(view, { query: "", mode: "all" });
      change(next);
    } catch (error) {
      $("dialog p").textContent = error.message;
    }
  };
}
function compile(source, create, keep) {
  const next = documentFor(source);
  if (keep) next.rows = history.doc.rows;
  if (create) {
    if (pages.length >= maxPages) throw new Error("This workspace is full.");
    history = historyFor(next);
    pages.push(history);
  } else history.commit(next);
  Object.assign(view, { query: "", mode: "all", order: "original" });
  render();
  fit();
}
function brief(create = false) {
  pop(
    "Product brief",
    `<form id="compile"><label>Source<textarea rows="12" maxlength="4096" required>${create ? "# Untitled\nCreate, search, filter and sort tasks." : esc(history.doc.source)}</textarea></label>${create ? "" : '<label class="check"><input type="checkbox" id="keep" checked> Keep current records</label><p>Uncheck to replace records with the ones in this brief.</p>'}<p id="error" role="alert"></p><button class="share">Compile</button></form>`,
  );
  $("#compile").onsubmit = (e) => {
    e.preventDefault();
    try {
      compile($("textarea").value, create, $("#keep")?.checked);
    } catch (error) {
      $("#error").textContent = error.message;
    }
  };
}
function download() {
  const snapshot = JSON.stringify({ doc: history.doc, selected, view, automatic, task }).replaceAll(
    "<",
    "\\u003c",
  );
  const file =
    '<!doctype html><html lang="en">' +
    document.head.outerHTML +
    '<body><div id="root"></div><script id="snapshot" type="application/json">' +
    snapshot +
    "</script>" +
    $("#licenses").outerHTML +
    $("#bundle").outerHTML +
    "</body></html>";
  saveFile(file, ".html", "text/html");
}
function saveFile(file, suffix, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([file], { type }));
  link.download = product.manifest.slug + suffix;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function mapSheet(sheet, title, preview) {
  const { headers, mapping } = sheet;
  preview.innerHTML = `<strong>Map ${sheet.records.length} records</strong>
 <p>Only mapped fields will be imported.</p>
 ${Object.keys(fields)
   .map(
     (key) => `<label>${key}<select data-field="${key}">
 ${key === "name" ? "" : '<option value="-1">Skip</option>'}
 ${headers.map((h, i) => `<option value="${i}" ${mapping[key] === i ? "selected" : ""}>${i + 1}. ${esc(h)}</option>`).join("")}
 </select></label>`,
   )
   .join("")}
 <p id="sample" role="status"></p><button id="read-sheet" class="share">Add as new page</button>`;
  const add = $("#read-sheet");
  function check() {
    const sample = $("#sample");
    try {
      const doc = sheetDocument(sheet, mapping, title);
      documentFor(doc.source);
      sample.textContent =
        "First record · " +
        [doc.rows[0].name, doc.rows[0].detail, doc.rows[0].amount].filter(Boolean).join(" · ");
      add.disabled = false;
      add.onclick = () => {
        history = historyFor(doc);
        pages.push(history);
        Object.assign(view, { mode: "all", order: "original", query: "" });
        choose(selected);
      };
    } catch (error) {
      sample.textContent = error.message;
      add.disabled = true;
    }
  }
  preview.querySelectorAll("select").forEach(
    (select) =>
      (select.onchange = () => {
        mapping[select.dataset.field] = Number(select.value);
        check();
      }),
  );
  check();
}
function files() {
  pop(
    "Workspace files",
    `<div class="file-tools">
 <p>${pages.length} pages · ${pages.reduce((n, p) => n + p.doc.rows.length, 0)} records</p>
 <button class="share" data-do="backup">Download workspace</button>
 <p>Includes all briefs and records. Search text and undo history stay in this session.</p>
 <button class="wide" data-do="csv">Download page as CSV</button>
 <label>Open workspace, exported app or CSV<input id="open" type="file" accept=".json,.html,.csv"></label>
 <div id="preview"></div>
 <hr>
 ${
   problem
     ? esc(problem)
     : store
       ? `<p>${store.enabled ? "Edits save automatically on this browser. Turning off removes the browser copy and keeps this session open." : "Save all pages on this browser and restore them when Canvas reopens."}</p>
 <button class="wide" data-do="consent">${store.enabled ? "Turn off and remove browser copy" : "Enable autosave"}</button>`
       : "Use workspace downloads to keep changes in offline files."
 }
 <p role="alert"></p></div>`,
  );
  $("#open").onchange = async (event) => {
    const input = event.target;
    const file = input.files[0];
    const preview = $("#preview");
    preview.replaceChildren();
    if (!file) return;
    try {
      if (file.size > maxBytes) throw new Error("File exceeds 4 MB.");
      const text = await file.text();
      if (!input.isConnected || file !== input.files[0]) return;
      if (/\.csv$/i.test(file.name)) {
        if (pages.length >= maxPages) throw new Error("Workspace is full.");
        return mapSheet(parseSheet(text), file.name.slice(0, -4), preview);
      }
      const data = decodeWorkspace(text);
      const fits = pages.length + data.pages.length <= maxPages;
      const pristine = pages.length === starters.length &&
        pages.every((page, i) => page === starters[i] && !page.canUndo && !page.canRedo);
      if (!fits && !pristine) throw new Error("Import would exceed 40 pages. Open in a fresh offline editor.");
      const names = data.pages.map((p) => esc(buildProduct(p.source).manifest.name)).join(", ");
      preview.innerHTML = `<p>${names}</p>
        ${fits ? `<button class="wide" id="import">Add ${data.pages.length} page(s)</button>` : ""}
        ${pristine ? '<button class="wide" id="restore">Replace starter pages</button>' : ""}`;
      function loadPages(replace) {
        const added = data.pages.map(historyFor);
        if (replace) pages.length = 0;
        pages.push(...added);
        history = added[data.active];
        Object.assign(view, { mode: "all", query: "", order: "original" });
        choose(data.selected);
      }
      if (fits) $("#import").onclick = () => loadPages(false);
      if (pristine) $("#restore").onclick = () => loadPages(true);
    } catch (error) {
      preview.textContent = "Cannot open file. " + error.message;
    }
  };
}
function command(action) {
  const [key, arg] = action.split(":");
  switch (key) {
    case "files":
      return files();
    case "csv":
      return saveFile(exportSheet(history.doc.rows), ".csv", "text/csv;charset=utf-8");
    case "backup":
      return saveFile(snapshot(), ".subjective.json", "application/json");
    case "consent":
      try {
        store.write(store.enabled ? null : snapshot());
        render();
      } catch (error) {
        $("dialog [role=alert]").textContent = error.message;
      }
      return;
    case "close":
      return $("dialog").close();
    case "layout":
      return layoutOptions();
    case "auto":
      task = $("#intent").value;
      automatic = true;
      return command("play");
    case "lock":
      task = $("#intent").value;
      if (innerWidth >= 740) layoutMemory(task, m => m.choose(systems[+arg].id));
      automatic = false;
      selected = +arg;
      return command("play");
    case "cycle":
      automatic = false;
      return choose((selected + 1) % systems.length);
    case "select":
      if (arg !== undefined) return choose(+arg);
      pan = false;
      break;
    case "hand":
      pan = true;
      break;
    case "fit":
      return fit();
    case "in":
    case "out":
      zoom = Math.min(2, Math.max(0.16, zoom * (key === "in" ? 1.2 : 1 / 1.2)));
      return transform();
    case "solo":
      solo = !solo;
      return choose(selected);
    case "play":
      pan = false;
      present = true;
      solo = true;
      return choose(selected);
    case "exit":
      automatic = false;
      present = false;
      solo = narrow.matches;
      return choose(selected);
    case "new":
      return edit(null);
    case "edit":
      return edit(+arg);
    case "save":
      return change({
        ...history.doc,
        rows: history.doc.rows.map((r) => (r.id === +arg ? { ...r, saved: !r.saved } : r)),
      });
    case "delete":
      return pop(
        "Remove record?",
        `<p>This removes the record from every view. You can undo the change.</p><button class="share" data-do="confirm:${arg}">Remove</button>`,
      );
    case "confirm":
      return change({ ...history.doc, rows: history.doc.rows.filter((r) => r.id !== +arg) });
    case "filter":
      view.mode = view.mode === "saved" ? "all" : "saved";
      break;
    case "sort":
      view.order = view.order === "name" ? "original" : "name";
      break;
    case "find": {
      const search = $(`[data-index="${selected}"] input`);
      if (!search)
        return pop("Find", "Search is not in this brief. Add search to the product brief to enable it.");
      return search.focus();
    }
    case "code":
      return pop(
        "Compiled plan",
        `<pre>${esc(
          JSON.stringify(
            product.panels.find((p) => p.view.id === activeSystem().id),
            null,
            2,
          ),
        )}</pre>`,
      );
    case "undo":
    case "redo":
      history[key]();
      Object.assign(view, { mode: "all", order: "original", query: "" });
      break;
    case "add-page":
      return brief(true);
    case "brief":
      return brief();
    case "template": {
      history = pages[+arg];
      Object.assign(view, { query: "", mode: "all", order: "original" });
      return choose(selected);
    }
    case "export":
      return download();
    case "menu":
      return pop(
        "Subjective C",
        `<div class="menu"><button data-do="files">Workspace files</button>${systems.map((s, i) => `<button data-do="select:${i}">${icon("Frame")}${s.name} / ${s.title}</button>`).join("")}<button data-do="brief">Edit brief</button><button data-do="add-page">New page</button>${pageButtons()}<button data-do="play">Present selected frame</button><button data-do="export">Download offline app</button>${offline ? "" : '<a href="/">Comparison playground ↗</a>'}</div>`,
      );
  }
  render();
}
root.addEventListener("click", (e) => {
  const button = e.target.closest("[data-do]");
  const frame = e.target.closest("[data-index]");
  if (frame && !pan && !e.target.closest("input,label") && selected !== +frame.dataset.index) {
    selected = +frame.dataset.index;
    if (!button) {
      render();
      return;
    }
  }
  if (button) command(button.dataset.do);
});
root.addEventListener("input", (e) => {
  if (!e.target.matches("[data-search]")) return;
  view.query = e.target.value;
  for (const frame of document.querySelectorAll(".frame")) {
    const input = frame.querySelector("input");
    if (input !== e.target) input.value = view.query;
    frame.querySelector(".results").innerHTML = collection(systems[+frame.dataset.index], product, rows());
  }
});
root.addEventListener("pointerdown", (e) => {
  if (
    present ||
    narrow.matches ||
    !e.target.closest("main") ||
    e.target.closest(".dock,#mobile") ||
    (!pan && e.target.closest(".frame"))
  )
    return;
  drag = [e.clientX - offset[0], e.clientY - offset[1]];
  root.setPointerCapture(e.pointerId);
});
root.addEventListener("pointermove", (e) => {
  if (!drag) return;
  offset = [e.clientX - drag[0], e.clientY - drag[1]];
  transform();
});
root.addEventListener("lostpointercapture", () => (drag = null));
root.addEventListener(
  "wheel",
  (e) => {
    if (!present && !narrow.matches && e.target.closest("main") && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      command(e.deltaY > 0 ? "out" : "in");
    }
  },
  { passive: false },
);
window.addEventListener("keydown", (e) => {
  if ($("dialog").open) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (present) download();
    else files();
    return;
  }
  if (e.target.matches("input,textarea,select")) return;
  const key = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && key === "z") {
    e.preventDefault();
    command(e.shiftKey ? "redo" : "undo");
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (key === "escape" && present) return command("exit");
  if (key === "/") {
    e.preventDefault();
    return command("find");
  }
  if (present) return;
  if (key === "v" || key === "h") command(key === "v" ? "select" : "hand");
  if (e.shiftKey && e.code === "Digit1") fit();
});
function resize() {
  if ($("dialog").open || document.activeElement?.matches("[data-search]")) return;
  if (present && automatic) {
    const decision = recommend();
    if (decision.index !== selected || decision.reason !== explanation) render();
  } else if (!present && previousNarrow !== narrow.matches) {
    solo = narrow.matches;
    render();
  }
  previousNarrow = narrow.matches;
  fit();
}
let previousNarrow = narrow.matches;
window.addEventListener("resize", resize);
root.addEventListener("close", resize, true);
root.addEventListener("focusout", (event) => {
  if (event.target.matches("[data-search]") && present && automatic) setTimeout(resize, 0);
});
render();
fit();

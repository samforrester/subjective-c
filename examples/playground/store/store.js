import { composer, todayView, stepsView } from "./today.js";
import { routes, compileStoreRoute } from "./workflow.js";

import { decisionView } from "./decisions.js";
import { demoSeries, calculate, trend } from "./forecast.js";
import "./store.css";
import "./today.css";
import DOMPurify from "dompurify";
import { createViewMemory } from "@subjective-c/core";
import { esc, photos, icon } from "../canvas/render.js";
import { stock } from "../canvas/model.js";
import { dailySales, catalog, plan, prices, orders, allocate } from "./catalog.js";

const $ = (selector) => document.querySelector(selector);
const money = (cents) =>
  cents === null ? "—" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const connected = !!document.querySelector('meta[name="shopify-sync"]');
const sample = catalog(
  [
    "Handle,Title,Variant SKU,Variant Price,Cost per item,Variant Inventory Qty",
    ...stock.map(([name, , price], i) =>
      [
        "object-" + i,
        name,
        "SC-00" + (i + 1),
        price,
        [120, 74, 55, 115, 580, 90][i],
        [28, 3, 0, 18, 5, 32][i],
      ].join(","),
    ),
  ].join("\n"),
);
const modes = ["Today", "Pricing", "Replenish", "Forecast", "Storefront"];
let series = demoSeries(sample.rows);
let data = sample,
  page = 0,
  query = "",
  mode = "Pricing",
  memory;
const defaults = { discount: 15, margin: 30, target: 12 };
let scenario = { ...defaults };
const cart = new Map();
try {
  if (location.protocol !== "file:") {
    memory = createViewMemory(localStorage, "subjective-c:store:v1", modes);
    mode = memory.snapshot().preferred || mode;
  }
} catch {
  memory = null;
}
let lens = "executive";
const startForecast = location.hash === "#forecast" || !!document.querySelector('meta[name="open-forecast"]');
if (startForecast) mode = "Forecast";
const startToday = location.hash === "#today" || !!document.querySelector('meta[name="open-today"]');
if (startToday) mode = "Today";
let persona = "owner",
  historyDate = "",
  draft = null,
  route = null,
  pendingSales = null;

const sum = (rows, fn) => rows.reduce((v, r) => v + fn(r), 0);
const markup = (el, html) => el.replaceChildren(DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true }));
const image = (r) =>
  data === sample
    ? `<img src="${photos[r.index]}" alt="">`
    : `<span class="tile">${esc(r.name.slice(0, 2))}</span>`;
const title = (r) =>
  `<strong>${esc(r.name)}</strong><small>${esc([r.options, r.sku || r.handle].filter(Boolean).join(" · "))}</small>`;
const control = (key, label, max, unit) =>
  `<label>${label}<output id="${key}-value"></output><input id="set-${key}" type="range" min="0" max="${max}" value="${scenario[key]}" data-unit="${unit}"></label>`;
markup(
  $("#root"),
  `
<header><b><i>SC</i> Subjective C</b><span>Store</span><button id="load">${icon("Plus")} Import Shopify CSV</button><input type="file" accept=".csv" id="upload" hidden></header>
<main>
<div class="heading"><div><small id="source"></small><h1>Merchandising</h1></div><button id="export" class="dark"></button></div>
${connected ? '<section class="shop-sync"><div><strong>Shopify Admin</strong><small id="snapshot-status">Load the active catalog to simulate changes locally.</small></div><label><input type="checkbox" id="sales-history"> Include 8 weeks of sales</label><button id="sync">Sync Shopify</button></section>' : ""}
<div role="status" id="notice"></div>
${composer}
<input id="daily-file" type="file" accept=".csv" hidden>
<dialog id="daily-dialog" aria-labelledby="daily-title">
<h2 id="daily-title">Import sales history</h2>
<p>Choose a CSV with Date, SKU and Units columns. Use YYYY-MM-DD and match each SKU to a unique variant in this catalog.</p>
<button data-daily="pick">Choose daily CSV</button><p id="daily-summary" role="status"></p>
<div class="line"><button data-daily="cancel">Cancel</button><button class="dark" data-daily="apply" disabled>Use history</button></div>
</dialog>
<section id="metrics" aria-label="Scenario totals"></section>
<div class="layout"><article>
<nav>${modes.map((m) => `<button data-mode="${m}">${m}</button>`).join("")}</nav>
<div id="today-content"></div><div id="decision-panel"></div><div id="forecast-note"></div>
<div id="shopper" hidden><label>Show first <select id="interest"><option value="featured">Featured</option><option value="price">Lowest price</option><option value="savings">Biggest savings</option><option value="related">Similar to my bag</option></select></label></div>
<div class="filter"><input placeholder="Find a product or SKU" aria-label="Search variants" type="search" id="query"><span id="scope"></span></div>
<div id="items"></div>
<div class="pager"><button id="prev">Previous</button><span id="position"></span><button id="next">Next</button></div>
</article><aside>
<div class="line"><strong>Scenario</strong><button id="reset">Reset</button></div>
<div id="forecast-options" hidden>
<label>Buying priority<select id="objective"><option value="availability">Prevent stockouts</option><option value="profit">Gross profit</option><option value="revenue">Revenue</option></select></label>
<label>Lead time <output id="lead-value"></output><input id="lead" type="range" min="1" max="90" value="14"></label>
<label>Buffer <output id="buffer-value"></output><input id="buffer" type="range" min="0" max="30" value="3"></label>
<label>Seasonal demand <output id="season-value"></output><input id="season" type="range" min="10" max="300" step="5" value="100"></label>
</div><div id="price-options">
${control("discount", "Markdown", 80, "%")}${control("margin", "Margin floor", 90, "%")}
<label class="switch"><input type="checkbox" id="surplus"> Only discount above target stock</label>
</div>${control("target", "Target stock", 100, " units")}
<label>Buying budget (USD)<input id="budget" type="number" min="0" max="1000000000" step=".01" placeholder="Unlimited"></label>
<div id="impact"></div><div id="basket"></div>
<div id="memory"></div>
</aside></div>
<footer>Local simulation · USD · Changes apply to all variants. Search only filters the view. Scenario controls never write to Shopify.</footer>
</main>`,
);
function updateMemory() {
  if (!memory) return;
  try {
    const { enabled, preferred, counts } = memory.snapshot();
    markup(
      $("#memory"),
      `<button id="remember">${enabled ? "Forget views" : "Remember my views"}</button><small>${enabled ? "Starts in " + (preferred || "Pricing") + " based on your last ten choices. " + modes.map((m) => m + " " + (counts[m] || 0)).join(" · ") : "Use your most frequent view on this browser."}</small>`,
    );
  } catch {
    memory = null;
    $("#memory").textContent = "Browser memory unavailable.";
  }
}

function row(r) {
  const remaining = r.stock === null ? Infinity : r.stock - (cart.get(r.index) || 0);
  const product = `<div class="product">${image(r)}<div>${title(r)}</div></div>`;
  if (mode === "Storefront")
    return `<section>${product}<div class="line"><div>${r.price !== r.next ? `<s>${money(r.price)}</s> ` : ""}<strong>${money(r.next)}</strong></div><button data-add="${r.index}" ${remaining <= 0 ? "disabled" : ""}>${remaining > 0 ? "Add" : r.stock > 0 ? "In bag" : "Sold out"}</button></div></section>`;
  if (mode === "Forecast")
    return `<tr><td>${product}</td><td>${trend(series.get(r.id) ?? Array(56).fill(0))}</td><td>${r.cover === null ? "—" : r.cover.toFixed(1) + " d"}</td><td>${r.target}</td><td><b>${r.order}</b><small>${r.stock === null ? "No stock data" : r.cost === null ? "No cost" : r.shortage > r.order ? r.shortage - r.order + " unfunded" : ""}</small></td></tr>`;
  const cells =
    mode === "Pricing"
      ? `<td>${money(r.price)}</td><td><b>${money(r.next)}</b><small>${r.reason}</small></td><td>${r.cost === null || !r.next ? "—" : ((1 - r.cost / r.next) * 100).toFixed(1) + "%"}</td>`
      : `<td>${r.stock ?? "—"}</td><td><b>${r.order ?? "—"}</b></td><td>${money(r.cost === null || r.order === null ? null : r.cost * r.order)}</td>`;
  return `<tr><td>${product}</td>${cells}</tr>`;
}
let changes;
const settingsKeys = ["budget", "lead", "buffer", "season", "objective", "interest"];
function capture() {
  return {
    mode,
    lens,
    persona,
    page,
    query,
    cart: [...cart],
    scenario: { ...scenario },
    surplus: $("#surplus").checked,
    settings: Object.fromEntries(settingsKeys.map((k) => [k, $("#" + k).value])),
  };
}
function restore(snapshot) {
  ({ mode, lens, persona, page, query } = snapshot);
  scenario = { ...snapshot.scenario };
  cart.clear();
  for (const [i, n] of snapshot.cart) cart.set(i, n);
  $("#surplus").checked = snapshot.surplus;
  $("#query").value = query;
  for (const [key, value] of Object.entries(snapshot.settings)) $("#" + key).value = value;
}
function applyStep(i) {
  const patch = route.steps[i].patch;
  route.before[i] = capture();
  route.at = i;
  mode = patch.mode;
  page = 0;
  query = $("#query").value = "";
  for (const key of settingsKeys) if (key in patch) $("#" + key).value = patch[key];
  for (const key of Object.keys(scenario)) if (key in patch) scenario[key] = patch[key];
  if ("surplus" in patch) $("#surplus").checked = patch.surplus;
  if (patch.lens) lens = patch.lens;
}
function clearDraft() {
  draft = null;
  $("#draft").replaceChildren();
}
function preview() {
  clearDraft();
  try {
    draft = compileStoreRoute($("#route-text").value, !!series);
    markup($("#draft"), stepsView(draft));
  } catch (error) {
    $("#draft").textContent = error.message;
  }
}
$("#route-form").onsubmit = (e) => {
  e.preventDefault();
  preview();
};
$("#route-text").oninput = clearDraft;
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !$("#daily-dialog").open) {
    e.preventDefault();
    if (route) return;
    mode = "Today";
    render();
    $("#route-text").focus();
  }
});
// A completed simulation can stage intent only. The CLI chooses the workflow
// separately and recomputes decisions from Shopify, never browser inventory.
function stageWorkflow(brief) {
  if (!connected || !data.domain || historyDate || !document.querySelector('meta[name="today-handoff"]'))
    return;
  fetch("/api/shopify/today", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ shop: data.domain, brief }),
  })
    .then(async (response) => {
      if (!response.ok) throw Error("Unable to stage workflow");
      console.info("Shopify operator --today=" + (await response.json()).id);
    })
    .catch(() => console.warn("Today workflow was not staged."));
}
function navigate(action) {
  if (action === "dismiss") return clearDraft();
  if (action === "start" && draft) {
    route = { steps: draft, before: [], brief: $("#route-text").value };
    clearDraft();
    applyStep(0);
  } else if (route) {
    if (action === "undo") {
      restore(route.before[0]);
      route = null;
    } else if (action === "back" && route.at > 0) {
      restore(route.before[route.at]);
      route.at--;
    } else if (action === "next" && route.at + 1 < route.steps.length) applyStep(route.at + 1);
    else if (action === "next") {
      stageWorkflow(route.brief);
      route = null;
    }
  }
  render();
  const target = $("#itinerary [data-route=next]") ?? $("nav [aria-pressed=true]");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}
$("#daily-file").onchange = async (e) => {
  const file = e.target.files[0],
    source = data;
  if (!file) return;
  pendingSales = null;
  $('[data-daily="apply"]').disabled = true;
  try {
    if (file.size > 16000000) throw Error("Use a file under 16 MB.");
    const result = dailySales(await file.text(), source.rows);
    if (data !== source || !$("#daily-dialog").open || file !== e.target.files[0]) return;
    pendingSales = result;
    const start = new Date(Date.parse(result.end) - 55 * 86400000).toISOString().slice(0, 10);
    $("#daily-summary").textContent =
      start +
      " to " +
      result.end +
      " · " +
      result.series.size +
      " of " +
      data.rows.length +
      " variants reported. Missing days and SKUs count as zero. Older rows are ignored. This replaces the current sales history.";
    $('[data-daily="apply"]').disabled = false;
  } catch (error) {
    if (file !== e.target.files[0]) return;
    $("#daily-summary").textContent = error.message;
  } finally {
    if (file === e.target.files[0]) e.target.value = "";
  }
};

function render() {
  const today = mode === "Today";
  const forecasting = mode === "Forecast";
  $("main").classList.toggle("today", today);
  $("#studio").hidden = !today || !!route;
  $("#itinerary").hidden = !route;
  if (route) markup($("#itinerary"), stepsView(route.steps, route.at));
  else $("#itinerary").replaceChildren();
  $("h1").textContent = today ? "Today" : "Merchandising";
  $("#export").hidden = today;
  const source = historyDate
    ? "Daily sales through " + historyDate
    : data === sample
      ? "Demo sales"
      : "Shopify sales";
  $("#forecast-options").hidden = !forecasting;
  $("#price-options").hidden = forecasting;
  $("#shopper").hidden = mode !== "Storefront";
  for (const id of ["lead", "buffer", "season"])
    $("#" + id + "-value").textContent = $("#" + id).value + (id === "season" ? "%" : " days");
  const available = !!series;
  $("#forecast-note").textContent = forecasting
    ? available
      ? source +
        " · Eight weeks, oldest first. Targets include lead time and buffer, with target stock as the minimum."
      : "Sales history required. Load daily CSV in Today or sync Shopify with sales enabled."
    : "";
  changes = plan(data.rows, scenario);
  if ($("#surplus").checked)
    changes = changes.map((r) =>
      r.stock === null || r.stock <= scenario.target ? { ...r, next: r.price, reason: "Stock protected" } : r,
    );
  const cap = $("#budget");
  const constrained = cap.value !== "" || !cap.validity.valid;
  let requested = sum(changes, (r) => r.order || 0);
  if (constrained) changes = allocate(changes, cap.validity.valid ? Math.round(cap.valueAsNumber * 100) : 0);
  const report =
    (forecasting || today) && series
      ? calculate(
          data.rows,
          series,
          scenario.target,
          constrained
            ? cap.validity.valid
              ? Math.round(cap.valueAsNumber * 100)
              : 0
            : Number.MAX_SAFE_INTEGER,
        )
      : null;
  if (today)
    markup(
      $("#today-content"),
      todayView({
        report,
        series,
        rows: changes,
        role: persona,
        money,
        image,
        target: scenario.target,
        budget: constrained ? Math.round(cap.valueAsNumber * 100) || 0 : null,
      }),
    );
  else $("#today-content").replaceChildren();
  markup($("#decision-panel"), forecasting && report ? decisionView(report, lens, money) : "");
  if (forecasting) {
    changes = report?.decisions ?? [];
    requested = sum(changes, (r) => r.shortage);
  }
  const restock = mode === "Replenish" || forecasting;
  const filtered = changes.filter((r) =>
    [r.name, r.handle, r.options, r.sku].some((s) => s.toLowerCase().includes(query)),
  );
  if (forecasting) filtered.sort((a, b) => b.score - a.score);
  else if (restock) filtered.sort((a, b) => (b.order ?? -1) - (a.order ?? -1));
  if (mode === "Storefront") {
    const focus = $("#interest").value;
    const chosen = changes.filter((r) => cart.has(r.index));
    const similarity = (r) =>
      chosen.some(
        (c) => c.handle === r.handle || (data === sample && stock[c.index][1] === stock[r.index][1]),
      );
    const score = (r) =>
      focus === "price"
        ? -r.next
        : focus === "savings"
          ? r.price - r.next
          : focus === "related"
            ? Number(similarity(r)) * 2 - Number(cart.has(r.index))
            : 0;
    filtered.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || score(b) - score(a));
  }
  const slice = filtered.slice(page * 24, page * 24 + 24);
  for (const btn of document.querySelectorAll("nav [data-mode]"))
    btn.setAttribute("aria-pressed", String(mode === btn.dataset.mode));
  for (const key of Object.keys(scenario)) {
    const el = $("#set-" + key);
    el.value = scenario[key];
    $("#" + key + "-value").textContent = el.value + el.dataset.unit;
  }
  $("#source").textContent =
    data === sample
      ? "Studio Supply  /  Demo catalog"
      : (data.domain || "Shopify CSV") + "  /  " + data.rows.length + " variants";
  if (today) $("#source").textContent += " · " + (series ? source : "No sales history");
  const units = sum(changes, (r) => r.order || 0);
  const inventory = sum(changes, (r) => Math.max(0, r.stock) * (r.next ?? r.price));
  const loss = sum(changes, (r) => Math.max(0, r.stock) * (r.price - (r.next ?? r.price)));
  const buy = sum(changes, (r) => r.order * r.cost);
  const missing = changes.filter((r) => r.stock === null).length;
  const unpriced = changes.filter((r) => r.order > 0 && r.cost === null).length;
  markup(
    $("#metrics"),
    `<div>Stock at sale price<b>${money(inventory)}</b><small>${missing ? missing + " missing quantities excluded" : "Current on-hand units"}</small></div><div>Markdown value<b>${money(loss)}</b><small>${changes.filter((r) => r.next < r.price).length} of ${changes.length} prices reduced</small></div><div>Reorder cost<b>${money(buy)}</b><small>${units} units${unpriced ? " · " + unpriced + " lines missing cost" : ""}</small></div>`,
  );
  if (forecasting) {
    const t = report?.totals;
    markup(
      $("#metrics"),
      t
        ? `<div>28-day revenue<b>${money(t.revenue)}</b><small>At current stock and prices</small></div><div>Gross profit<b>${money(t.grossProfit)}</b><small>${t.unknownCostUnits} units without cost excluded</small></div><div>Buying plan<b>${money(t.spend)}</b><small>${t.atRisk} variants at risk before delivery</small></div>`
        : "",
    );
  }
  $("#scope").textContent = filtered.length + " variants";
  $("#position").textContent = filtered.length
    ? page * 24 + 1 + "–" + (page * 24 + slice.length) + " of " + filtered.length
    : "No matches";
  $("#prev").disabled = !page;
  $("#next").disabled = (page + 1) * 24 >= filtered.length;
  const cards = mode === "Storefront";
  $("#items").className = cards ? "cards" : "";
  markup(
    $("#items"),
    !slice.length
      ? "<p>No matching variants.</p>"
      : cards
        ? slice.map(row).join("")
        : `<table><thead><tr><th>Variant</th>${(forecasting ? ["Sales", "Cover", "Target", "Buy"] : restock ? ["Stock", "Order", "Cost"] : ["List", "Sale", "Margin"]).map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${slice.map(row).join("")}</tbody></table>`,
  );
  $("#export").textContent = restock ? "Download reorder CSV" : "Download product CSV";
  $("#export").hidden = today || (!!data.domain && !restock);
  $("#export").disabled = restock && !units;
  const limited = changes.filter((r) => r.reason).length;
  markup(
    $("#impact"),
    `${constrained ? `<strong>${cap.validity.valid ? money(Math.round(cap.valueAsNumber * 100) - buy) + " left" : "Invalid budget · orders paused"}</strong><p>${units} of ${requested} units funded. Each round starts with the lowest stock. Missing costs are skipped.</p>` : ""}<strong>${limited} price exceptions</strong><p>Prices never increase. With a floor, variants missing cost or already below the floor keep their price.</p><p>Reorders exclude missing quantities. Totals exclude unknown costs.</p>`,
  );
  if (forecasting)
    markup(
      $("#impact"),
      report
        ? `<strong>${units} of ${requested} units funded</strong><p>Cover shows days of stock at the forecast sales rate. ${report.method === "exact" ? "Exact budget optimization." : report.method === "approximate" ? "Large catalog · approximate allocation." : "Lowest stock cover first."} This simulation excludes incoming orders.</p>`
        : "",
    );
  const bag = changes.filter((r) => cart.has(r.index));
  markup(
    $("#basket"),
    cards
      ? `<strong>Preview bag · ${money(sum(bag, (r) => cart.get(r.index) * r.next))}</strong>${bag.map((r) => `<div class="line">${cart.get(r.index)} × ${esc(r.name + " " + r.options)}<button data-minus="${r.index}" aria-label="Remove one ${esc(r.name)}">−</button></div>`).join("")}`
      : "",
  );
  updateMemory();
}
$("#root").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const {
    mode: choice,
    add,
    minus,
    plan: objective,
    lens: role,
    focusItem,
    example,
    route: action,
    persona: perspective,
    openItem,
    destination,
    daily,
  } = button.dataset;
  if (action) return navigate(action);
  if (example !== undefined) {
    $("#route-text").value = routes[example];
    return preview();
  }
  if (perspective) {
    persona = perspective;
    render();
    $('[data-persona="' + persona + '"]').focus({ preventScroll: true });
    return;
  }
  if (button.hasAttribute("data-suggestion")) {
    $("#route-text").value = button.dataset.suggestion;
    preview();
    $("#route-text").focus();
    return;
  }
  if (button.hasAttribute("data-history")) {
    $("#daily-file").value = "";
    $("#daily-summary").textContent = "";
    pendingSales = null;
    $('[data-daily="apply"]').disabled = true;
    $("#daily-dialog").showModal();
    return;
  }
  if (daily) {
    if (daily === "pick") return $("#daily-file").click();
    if (daily === "apply" && pendingSales) {
      series = pendingSales.series;
      historyDate = pendingSales.end;
      clearDraft();
      page = 0;
      render();
    }
    $("#daily-dialog").close();
    return;
  }
  if (openItem !== undefined) {
    const r = data.rows.find((r) => r.index === Number(openItem));
    mode = destination;
    $("#query").value = r.sku || r.name;
    query = $("#query").value.toLowerCase();
    page = 0;
    render();
    $("#query").focus();
    return;
  }
  if (objective || role) {
    if (role) lens = role;
    if (objective) {
      $("#objective").value = objective;
      page = 0;
    }
    render();
    $(role ? '[data-lens="' + role + '"]' : '[data-plan="' + objective + '"]').focus({ preventScroll: true });
    return;
  }
  if (focusItem !== undefined) {
    const item = data.rows.find((r) => r.index === Number(focusItem));
    $("#query").value = item.sku || item.name;
    query = $("#query").value.toLowerCase();
    page = 0;
    render();
    $("#query").focus();
    return;
  }
  if (choice) {
    if (mode === "Today") query = $("#query").value = "";
    mode = choice;
    page = 0;
    try {
      memory?.choose(choice);
    } catch {
      $("#notice").textContent = "View could not be saved.";
    }
  } else if (add || minus) {
    const key = Number(add ?? minus);
    const count = (cart.get(key) || 0) + (add ? 1 : -1);
    if (count > 0) cart.set(key, count);
    else cart.delete(key);
  } else
    switch (button.id) {
      case "load":
        return $("#upload").click();
      case "remember":
        try {
          if (memory.snapshot().enabled) memory.forget();
          else memory.enable();
        } catch {
          $("#notice").textContent = "Browser storage unavailable.";
        }
        break;
      case "prev":
        page--;
        break;
      case "next":
        page++;
        break;
      case "reset":
        $("#lead").value = 14;
        $("#buffer").value = 3;
        $("#season").value = 100;
        $("#objective").value = "availability";
        $("#budget").value = "";
        $("#surplus").checked = false;
        scenario = { discount: 0, margin: 0, target: 0 };
        break;
      case "export": {
        const order = mode === "Replenish" || mode === "Forecast";
        if (data.domain && !order) return;
        const csv = order ? orders(changes) : prices(data, changes);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        link.download = order ? "reorder.csv" : "products.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        return;
      }
      default:
        return;
    }
  render();
});
$("#budget").oninput = render;
$("#surplus").onchange = render;
$("#query").oninput = (e) => {
  query = e.target.value.trim().toLowerCase();
  page = 0;
  render();
};
for (const key of Object.keys(scenario))
  $("#set-" + key).oninput = (e) => {
    scenario[key] = +e.target.value;
    render();
  };
for (const key of ["lead", "buffer", "season", "objective", "interest"])
  $("#" + key).oninput = () => {
    page = 0;
    render();
  };
function loadCatalog(next) {
  historyDate = "";
  route = null;
  clearDraft();
  pendingSales = null;
  $("#daily-dialog").close();
  series = next.series ? new Map(next.series) : null;
  data = next;
  scenario = { discount: 0, margin: 0, target: 0 };
  $("#budget").value = "";
  lens = "executive";
  $("#surplus").checked = false;
  cart.clear();
  page = 0;
  $("#query").value = query = "";
}
if (connected)
  $("#sync").onclick = async () => {
    $("#sync").disabled = $("#load").disabled = true;
    $("#notice").textContent = "Reading Shopify…";
    try {
      const response = await fetch(
        $("#sales-history").checked ? "/api/shopify/forecast" : "/api/shopify/snapshot",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result?.error || "Open the local server at 127.0.0.1.");
      loadCatalog(result);
      const last = result.last;
      $("#snapshot-status").textContent =
        "Synced " +
        new Date(result.at).toLocaleString() +
        (last
          ? " · " +
            (last.apply ? "Operator" : "Dry run") +
            " " +
            new Date(last.at).toLocaleString() +
            " · " +
            last.verified +
            "/" +
            last.actions +
            " verified · " +
            last.exceptions +
            " exceptions · " +
            last.orders +
            " orders scanned · " +
            money(last.spend) +
            " planned purchases"
          : "");
      $("#notice").textContent = "";
      render();
    } catch (error) {
      $("#notice").textContent = error.message;
    } finally {
      $("#sync").disabled = $("#load").disabled = false;
    }
  };
$("#upload").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (connected) $("#sync").disabled = true;
  $("#load").disabled = true;
  try {
    if (file.size > 16000000) throw Error("Choose a CSV under 16 MB.");
    loadCatalog(catalog(await file.text()));
    if (connected) $("#snapshot-status").textContent = "CSV in use. Sync again to return to Shopify.";
    $("#notice").textContent = "Loaded " + file.name + ". Adjust the scenario below.";
    render();
  } catch (error) {
    $("#notice").textContent = error.message;
  } finally {
    e.target.value = "";
    if (connected) $("#sync").disabled = false;
    $("#load").disabled = false;
  }
};
if (startForecast || startToday) {
  $("#budget").value = "2000";
  $("#objective").value = "profit";
}
render();

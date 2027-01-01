import { recommend } from "../../shopify/review.js";
import { esc, icon } from "../canvas/render.js";

import { routes } from "./workflow.js";
export const composer = `
<section id="studio" aria-label="Plan a workflow">
  <form id="route-form"><label for="route-text">${icon("Command", 18)} <span>What do you want to do?</span></label>
    <input id="route-text" aria-label="Describe a workflow" autocomplete="off" maxlength="480" placeholder="Maximize profit with $1,500 then check stock">
    <button class="dark" type="submit">Preview steps</button>
  </form>
  <div class="examples">${["Buying plan", "Surplus sale", "Delivery delay", "Restock"].map((label, i) => `<button data-example="${i}" title="${routes[i]}">${label} ↗</button>`).join("")}</div>
  <div id="draft" aria-live="polite"></div>
</section>
<div id="itinerary" aria-label="Workflow"></div>
`;
export function stepsView(steps, current) {
  const active = Number.isInteger(current);
  return `<div class="step-list">${steps.map((s, i) => `<div ${active && current === i ? 'aria-current="step"' : ""}><span>${i + 1}</span><div><strong>${s.label}</strong><small>${esc(s.notes.join(" · "))}</small></div></div>`).join("")}</div>
  <div class="step-actions">${active ? `<button data-route="undo">Undo workflow</button>${current ? '<button data-route="back">Previous</button>' : ""}<button class="dark" data-route="next">${current + 1 === steps.length ? "Finish" : "Next step →"}</button>` : '<small>Simulation only · No live writes</small><button data-route="dismiss">Cancel</button><button class="dark" data-route="start">Start workflow →</button>'}</div>`;
}

const views = { owner: "Owner", buyer: "Buyer", finance: "Finance", growth: "Growth" };
function historyChart(series) {
  const weeks = Array(8).fill(0);
  for (const days of series.values()) days.forEach((n, d) => (weeks[Math.floor(d / 7)] += n));
  const peak = Math.max(1, ...weeks);
  const pts = weeks.map((v, i) => [24 + 68 * i, 142 - (115 * v) / peak]);
  const path = pts.map(([x, y], i) => (i ? "L" : "M") + x + " " + y).join(" ");
  const label = "Weekly units, oldest to newest: " + weeks.join(", ");
  const diff = weeks[7] - weeks[6];
  return `<div class="sales-curve"><small>Units sold · Latest 7 days</small><h2>${weeks[7].toLocaleString("en-US")} <span>${diff > 0 ? "+" : ""}${diff} vs prior week</span></h2>
    <svg role="img" aria-label="${label}" viewBox="0 0 524 174"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b8f575" stop-opacity=".34"/><stop offset="100%" stop-color="#b8f575" stop-opacity="0"/></linearGradient></defs>
    ${[30, 85, 140].map((y) => `<path d="M24 ${y}H500" stroke="#fff" stroke-opacity=".14" stroke-dasharray="4 5"/>`).join("")}
    <path d="${path} L500 145 H24 Z" fill="url(#wash)"/><path d="${path}" stroke="#cbfb73" stroke-width="3" fill="none" stroke-linejoin="round"/>
    ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="#cbfb73"/><text x="${x}" y="${y - 11}" text-anchor="middle" fill="white" font-size="14">${weeks[i]}</text><text x="${x}" y="166" text-anchor="middle" fill="#c6d6cd" font-size="12">${i === 7 ? "Latest" : "W" + (i + 1)}</text>`).join("")}</svg></div>`;
}
export function todayView({ report, series, rows, role, money, image, target, budget }) {
  const forecast = report?.decisions;
  const records = forecast ?? rows;
  const sum = (fn) => records.reduce((n, r) => n + fn(r), 0);
  const units = sum((r) => r.order || 0);
  const spend = sum((r) => r.order * r.cost);
  const sold = records.filter((r) => r.stock !== null && r.stock <= 0);
  const risk = forecast
    ? forecast.filter((r) => r.stock !== null && r.stock < r.lead)
    : records.filter((r) => r.stock !== null && r.stock < target);
  const ordered = records.filter((r) => r.order > 0).sort((a, b) => b.order * b.cost - a.order * a.cost);
  const priority = (r) => r.cover ?? (r.stock === null ? Infinity : r.stock);
  const stockList = risk.slice().sort((a, b) => priority(a) - priority(b));
  const featured = records
    .filter((r) => r.stock > (r.lead ?? 0) && (r.daily ?? 1) > 0 && r.cost !== null && r.price > r.cost)
    .sort((a, b) => (b.daily ?? 1) * (b.price - b.cost) - (a.daily ?? 1) * (a.price - a.cost));
  const title = (r) => esc([r.name, r.options].filter(Boolean).join(" · "));
  const list = (items, type, empty) =>
    items.length
      ? items
          .slice(0, 5)
          .map(
            (r) => `
  <button class="pick" data-open-item="${r.index}" data-destination="${type === "shelf" ? "Storefront" : type === "cash" && forecast ? "Forecast" : "Replenish"}">
  ${image(r)}<span><strong>${title(r)}</strong><small>${esc(r.sku || r.handle)}</small></span>
  <span>${type === "cash" ? money(r.cost * r.order) : type === "shelf" ? money(r.price - r.cost) : r.stock + " on hand"}<small>${type === "cash" ? r.order + " units" : type === "shelf" ? "List margin" : forecast && r.cover !== null ? r.cover.toFixed(1) + " days left" : "Target " + (r.target ?? target)}</small></span>→</button>`,
          )
          .join("")
      : `<p>${empty}</p>`;
  const purchase = `<div class="brief-box"><div class="line"><h3>Buying plan</h3><button data-mode="${forecast ? "Forecast" : "Replenish"}">Review →</button></div><h2>${money(spend)}</h2>
  <small>${units} units across ${ordered.length} variants · ${budget === null ? "Unlimited budget" : money(budget) + " limit"}</small>
  ${list(ordered, "cash", "No funded purchases. Check target, budget and cost data.")}</div>`;
  const alert = `<div class="brief-box"><div class="line"><h3>${forecast ? "At risk before delivery" : "Below stock target"}</h3><button data-mode="Replenish">All stock →</button></div>
    <h2>${risk.length} <span>variants · ${sold.length} out of stock</span></h2>
    ${list(stockList, "stock", "No tracked variants below this threshold.")}</div>`;
  const growth = `<div class="brief-box"><div class="line"><h3>Shelf candidates</h3><button data-mode="Storefront">Preview →</button></div>
    <p>${forecast ? "Above lead-time demand, ranked by daily gross profit." : "In-stock variants ranked by gross profit per unit."}</p>
    ${list(featured, "shelf", "No eligible variants with stock and positive margin.")}</div>`;
  const plan = report?.tools.finance.downside;
  const finance = `<div class="brief-box"><h3>Capital at risk</h3>${
    plan
      ? `<h2>${money(plan.profit)}</h2><p>Projected incremental gross profit if demand drops 25%. The current plan projects ${money(report.totals.addedProfit)}. ${plan.unsold} units would be left over in the downside case.</p>
  <button data-mode="Forecast">Compare plans →</button>`
      : `<p>Load sales history to model a decline in demand. ${sum((r) => Number(r.cost === null))} variants have unknown costs.</p>`
  }</div>`;
  const chart = series
    ? historyChart(series)
    : `<div class="sales-curve"><small>Sales history</small><h2>Bring your own sales</h2><p>Import daily units for your product SKUs to unlock an eight-week trend and profit forecast.</p><button data-history>Load daily CSV</button></div>`;
  const panels = {
    owner: [chart, alert, purchase, growth],
    buyer: [alert, purchase, chart, finance],
    finance: [purchase, finance, alert, chart],
    growth: [growth, chart, alert, purchase],
  };
  const plans = report?.tools.executive.plans;
  const best = plans && recommend(plans);
  const goal = {
    availability: "Protect availability",
    profit: "Maximize profit",
    revenue: "Maximize revenue",
  };
  const suggestions = {
    owner: [
      best ? goal[best.goal] + " then stress test" : "Check stock then preview storefront",
      best
        ? "Highest modeled gross profit across three buying plans at the current budget · " +
          money(best.profit)
        : "Check stock before you choose what to display.",
    ],
    buyer: [
      forecast ? "Protect availability then check stock" : "Check stock",
      risk.length + " variants below " + (forecast ? "lead-time demand" : "target stock") + ".",
    ],
    finance: [
      forecast ? "Stress test then maximize profit" : "Check stock",
      forecast
        ? "Compare the downside case against a profit-first allocation."
        : "Check purchase costs and missing data.",
    ],
    growth: [
      forecast && featured.length
        ? "Find a product to feature then preview storefront"
        : "Preview storefront",
      featured.length
        ? featured.length + " candidates with spare stock and positive margin."
        : "Check availability before promoting products.",
    ],
  };
  const [suggestion, reason] = suggestions[role];
  return `<div class="today-bar"><div class="role-switch" aria-label="Workspace perspective">${Object.entries(
    views,
  )
    .map(([key, name]) => `<button data-persona="${key}" aria-pressed="${key === role}">${name}</button>`)
    .join("")}</div><button data-history>Load daily CSV</button></div>
  <div class="suggestion"><div><strong>${suggestion}</strong><small>${esc(reason)}</small></div><button data-suggestion="${suggestion}">Preview steps →</button></div>
  <div class="brief-grid">${panels[role].join("")}</div>`;
}

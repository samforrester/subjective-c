import { esc } from "../canvas/render.js";

const labels = { availability: "Stock cover", profit: "Gross profit", revenue: "Revenue" };
const roles = {
  executive: "Overview",
  finance: "Finance",
  merchandising: "Inventory",
  growth: "Growth",
  experience: "Storefront",
};
export function decisionView(report, role, money) {
  const { tools, decisions, goal } = report;
  const plans = tools.executive.plans;
  const plan = plans.find((p) => p.goal === goal);
  const best = plans.reduce((a, b) => (a.profit >= b.profit ? a : b));
  const max = Math.max(1, ...plans.map((p) => p.profit));
  const row = (index) => decisions.find((d) => d.index === index);
  const feature = row(tools.growth.feature);
  const first = row(tools.merchandising.first);
  const names = (r) => esc([r.name, r.options].filter(Boolean).join(" · "));
  const messages = {
    executive:
      best.profit > plan.profit
        ? `Switch to ${labels[best.goal]} for ${money(best.profit - plan.profit)} more projected profit, with ${best.units} units instead of ${plan.units}.`
        : `This plan projects ${money(plan.profit)} in extra gross profit on ${plan.units} units. ${plan.unfunded} units remain below target.`,
    finance: `If demand drops 25%, projected extra gross profit falls to ${money(plan.downside.profit)} with ${plan.downside.unsold} ordered units left over. ${tools.finance.unknown} variants lack stock or cost data.`,
    merchandising: first
      ? `${names(first)} has ${first.cover.toFixed(1)} days of cover against a ${tools.merchandising.leadDays}-day lead time. ${tools.merchandising.atRisk} variants could sell out before delivery.`
      : "No tracked variant is projected to run out before delivery.",
    growth: feature
      ? `Test ${names(feature)} at the top of the shelf. It has ${tools.growth.spare} units above projected lead-time demand. Compare product clicks per visit against the original order.`
      : "No profitable in-stock product has both recorded sales and stock above projected lead-time demand.",
    experience: `${tools.experience.inStock} variants available and ${tools.experience.soldOut} sold out. Preview the shelf with available items first.`,
  };
  const focus = role === "growth" ? feature : role === "merchandising" ? first : null;
  return `<section class="choices" aria-label="Compare buying plans">
  <div class="decision-heading"><strong>Compare buying plans</strong><span>28 days after delivery</span></div>
  <div class="options">${plans
    .map(
      (p) => `<button data-plan="${p.goal}" aria-pressed="${goal === p.goal}">
    <span>${labels[p.goal]}</span><b>${money(p.profit)}</b><small>extra gross profit</small>
    <i><em style="width:${Math.max(0, p.profit / max) * 100}%"></em></i>
    <small>${p.units} units · ${money(p.spend)} spend</small>
    <small>${money(p.revenue)} extra revenue</small>
  </button>`,
    )
    .join("")}</div>
  <div class="lenses">${Object.entries(roles)
    .map(([id, title]) => `<button data-lens="${id}" aria-pressed="${role === id}">${title}</button>`)
    .join("")}</div>
  <div class="insight"><p aria-live="polite">${messages[role]}</p>
  ${focus ? `<button data-focus-item="${focus.index}">Find item</button>` : role === "experience" ? '<button data-mode="Storefront">Preview shelf</button>' : ""}</div>
  </section>`;
}

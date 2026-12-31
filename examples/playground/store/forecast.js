import { direct } from "../../shopify/director.js";
export function demoSeries(rows) {
  return new Map(
    rows.map((r, i) => {
      const weekly = [
        [6, 8, 9, 11, 9, 12, 14, 16],
        [4, 2, 3, 5, 4, 5, 5, 6],
        [6, 8, 5, 3, 5, 1, 0, 0],
        [3, 3, 2, 2, 3, 2, 1, 2],
        [1, 0, 1, 1, 2, 1, 1, 2],
        [4, 5, 6, 4, 5, 7, 8, 10],
      ][i];
      return [
        r.index,
        weekly.flatMap((n) =>
          Array.from({ length: 7 }, (_, d) => Math.floor(n / 7) + Number(d >= 7 - (n % 7))),
        ),
      ];
    }),
  );
}
export function calculate(rows, series, target, budget) {
  const value = (id) => document.getElementById(id).value;
  const options = {
    goal: value("objective"),
    leadDays: +value("lead"),
    bufferDays: +value("buffer"),
    seasonPercent: +value("season"),
    target,
  };
  return direct(
    rows.map((r) => ({ ...r, id: r.id ?? r.index })),
    series,
    options,
    budget,
  );
}
export function trend(series) {
  const weeks = Array.from({ length: 8 }, (_, i) =>
    series.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0),
  );
  const label = weeks.join(", ") + " units by week";
  return `<div class="weekly" role="img" title="${label}" aria-label="${label}">${weeks.map((n) => `<span style="height:${Math.max(4, (n / Math.max(1, ...weeks)) * 100)}%"></span>`).join("")}</div>`;
}

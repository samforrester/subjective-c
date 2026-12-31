// Pick among already planned collection forms. This never grants an action or
// rewrites a plan. The host decides when a change can safely be presented.
export function recommendCollection({ width, count, images = 0, task = "browse", current } = {}) {
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(images) ||
    images < 0 ||
    images > count ||
    !["browse", "compare", "find"].includes(task)
  ) {
    throw new TypeError("Expected a positive width, valid record and image counts, and a supported task.");
  }
  function pick(form, reason) {
    return { form, reason };
  }
  // Keep a small dead band when an open window straddles a breakpoint.
  if (width < (current === "rows" ? 620 : 580)) {
    return pick("rows", "A narrow window leaves more space for names in a list.");
  }
  if (task === "compare" && width >= (current === "table" ? 700 : 740)) {
    return pick("table", "Aligned columns make it easier to compare values.");
  }
  if (task === "find") return pick("rows", "A list keeps matching names together while you search.");
  if (count >= 12 && width >= (current === "table" ? 840 : 880)) {
    return pick("table", "A wide window can show more records at once in a table.");
  }
  if (images && images * 2 >= count)
    return pick("grid", "At least half the records have images, so cards help you browse.");
  return pick("rows", "A list puts names first when most records have no image.");
}

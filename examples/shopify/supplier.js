// Contract for a merchant-owned purchasing gateway. Orders are all-or-nothing in USD.
export function supplier(env, transport = fetch) {
  const url = new URL(env.SUPPLIER_URL);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !env.SUPPLIER_TOKEN
  )
    throw Error("Configure an HTTPS supplier gateway and token.");
  const base = url.href.replace(/\/$/, "") + "/orders";
  async function request(id, body) {
    const response = await transport(body ? base : base + "/" + encodeURIComponent(id), {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        Authorization: "Bearer " + env.SUPPLIER_TOKEN,
        ...(body ? { "Content-Type": "application/json", "Idempotency-Key": id } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw Error("Supplier HTTP " + response.status + ". Check the order before resuming.");
    return response.json();
  }
  return { place: (po) => request(po.id, po), track: (id) => request(id) };
}
const stages = ["accepted", "shipped", "delivered", "cancelled"];
export function confirmation(po, result) {
  if (
    result?.id !== po.id ||
    result.totalCents !== po.totalCents ||
    result.currency !== "USD" ||
    !stages.includes(result.status) ||
    (po.status && stages.indexOf(result.status) < stages.indexOf(po.status)) ||
    (po.status === "delivered" && result.status === "cancelled")
  )
    throw Error("Supplier acknowledgment differs from the purchase order.");
  return {
    ...po,
    status: result.status,
    tracking: typeof result.tracking === "string" ? result.tracking : null,
    eta: typeof result.eta === "string" ? result.eta : null,
  };
}
export function pipeline(purchases, received, month) {
  const inbound = new Map();
  let spent = 0;
  for (const po of Object.values(purchases)) {
    if (po.status === "cancelled") continue;
    if (po.month === month) spent += po.totalCents;
    for (const line of po.lines) {
      const units = received[line.receiptId];
      if (units && (units.units !== line.units || units.inventoryItemId !== line.inventoryItemId))
        throw Error("Receipt differs from supplier line.");
      if (!units) inbound.set(line.variantId, (inbound.get(line.variantId) || 0) + line.units);
    }
  }
  return { spent, inbound };
}

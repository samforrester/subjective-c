import { readToday } from "./handoff.js";
import { supplier } from "./supplier.js";
import { mkdir, readFile, writeFile, rename, appendFile, unlink, open } from "node:fs/promises";
import { listen, signals } from "./events.js";
import { admin } from "./admin.js";
import { run } from "./operator.js";
import { orders } from "../playground/store/catalog.js";

const args = process.argv.slice(2);
const api = admin(process.env);
const root = ".shopify-state/" + api.domain;
const path = (name) => root + "/" + name;
const read = async (name, fallback) => {
  try {
    return JSON.parse(await readFile(name, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT" && fallback !== undefined) return fallback;
    throw e;
  }
};
async function write(name, value) {
  const file = path(name);
  await writeFile(file + ".tmp", typeof value === "string" ? value : JSON.stringify(value, null, 2), {
    mode: 0o600,
  });
  await rename(file + ".tmp", file);
}
if (args[0] === "dispatch") {
  if (!/^gid:\/\/shopify\/Order\/\d+$/.test(args[1])) throw Error("Pass a Shopify Order GID.");
  await api.shop();
  const order = await api.shipments(args[1]);
  if (!order || order.fulfillmentOrders.pageInfo.hasNextPage) throw Error("Missing or oversized order.");
  console.log(
    JSON.stringify(
      order.fulfillmentOrders.nodes.map((f) => ({
        orderId: order.id,
        id: f.id,
        updatedAt: f.updatedAt,
        dispatched: false,
        company: "",
        number: "",
        lines: f.lineItems.nodes
          .filter((l) => l.remainingQuantity > 0)
          .map((l) => ({ id: l.id, quantity: l.remainingQuantity })),
      })),
      null,
      2,
    ),
  );
} else {
  const [filename, ...flags] = args;
  const staged = flags.filter((f) => f.startsWith("--today="));
  if (
    !filename ||
    staged.length > 1 ||
    flags.some((f) => !["--apply", "--watch", "--purchase", "--brief", ...staged].includes(f))
  )
    throw Error(
      "Usage: npm run shopify -- policy.json [--apply] [--watch] [--purchase] [--today=<id>] or policy.json --brief",
    );
  const advise = flags.includes("--brief");
  if (advise && (flags.length !== 1 || !process.env.SUBJECTIVE_MODEL || !process.env.AI_GATEWAY_API_KEY))
    throw Error("Run --brief alone with SUBJECTIVE_MODEL and AI_GATEWAY_API_KEY configured.");
  const advisor = advise ? await import("../ai-sdk/brief.js") : null;
  const workflow = staged.length ? await readToday(root, api.domain, staged[0].slice(8)) : undefined;
  await mkdir(root, { recursive: true, mode: 0o700 });
  async function cycle() {
    const config = await read(filename);
    if (workflow !== undefined) {
      if (config.today !== undefined) throw Error("Choose either policy.today or --today=<id>.");
      config.today = workflow;
    }
    if (advise && !config.forecast) throw Error("A brief requires a forecast policy.");
    const lock = await open(path("operator.lock"), "wx", 0o600);
    try {
      const state = await read(path("state.json"), {});
      const jobs = config.fulfillment ? await read(path("dispatch.json"), []) : [];
      const receipts = config.receiving ? await read(path("receipts.json"), []) : [];
      const save = async (state, action) => {
        await write("state.json", state);
        if (action)
          await appendFile(
            path("events.jsonl"),
            JSON.stringify({ at: new Date().toISOString(), ...action, workflow: staged[0]?.slice(8) }) + "\n",
            { mode: 0o600 },
          );
      };
      const report = await run({
        api,
        supplier: process.env.SUPPLIER_URL ? supplier(process.env) : undefined,
        purchase: flags.includes("--purchase"),
        config,
        apply: flags.includes("--apply"),
        state,
        jobs,
        receipts,
        save,
      });
      if (workflow !== undefined) report.today.id = staged[0].slice(8);
      if (advise)
        report.brief = await advisor.brief({
          model: process.env.SUBJECTIVE_MODEL,
          review: report.forecast.tools,
        });
      await write("report.json", report);
      await write("reorder.csv", orders(report.reorder));
      console.log(
        JSON.stringify({ ...report, orders: report.orders.length, reorder: report.reorder.length }, null, 2),
      );
    } finally {
      await lock.close();
      await unlink(path("operator.lock"));
    }
  }
  const watch = flags.includes("--watch");
  const events = signals();
  const server =
    watch && process.env.SHOPIFY_WEBHOOK_PORT
      ? await listen({
          domain: api.domain,
          secret: process.env.SHOPIFY_WEBHOOK_SECRET,
          port: Number(process.env.SHOPIFY_WEBHOOK_PORT),
          notify: events.notify,
        })
      : null;
  if (server) console.log("Shopify event listener on 127.0.0.1:" + server.address().port);
  try {
    do {
      await cycle();
      if (!watch) break;
      await events.wait();
    } while (true);
  } finally {
    server?.close();
  }
}

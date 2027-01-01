import { createServer } from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { once } from "node:events";

const topics = new Set(["orders/paid", "orders/cancelled", "refunds/create", "inventory_levels/update"]);
export async function listen({ domain, secret, port, notify }) {
  if (!secret || !Number.isInteger(port) || port < 0 || port > 65535)
    throw Error("Invalid webhook listener configuration.");
  const seen = new Set();
  const server = createServer({ requestTimeout: 10000 }, async (req, res) => {
    const end = (status) => {
      res.writeHead(status);
      res.end();
    };
    const h = req.headers;
    if (req.url !== "/events/shopify" || req.method !== "POST") return end(404);
    if (h["x-shopify-shop-domain"] !== domain || !topics.has(h["x-shopify-topic"])) return end(403);
    const signature = Buffer.from(h["x-shopify-hmac-sha256"] || "", "base64");
    const mac = createHmac("sha256", secret);
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 5 * 1024 * 1024) return end(413);
        mac.update(chunk);
      }
    } catch {
      return end(400);
    }
    const expected = mac.digest();
    if (!size || signature.length !== expected.length || !timingSafeEqual(signature, expected))
      return end(401);
    // Use the authenticated payload digest for duplicate suppression. Never
    // parse or log the order, and always read fresh Shopify state on wake.
    const key = expected.toString("base64");
    if (!seen.has(key)) {
      seen.add(key);
      if (seen.size > 4096) seen.delete(seen.values().next().value);
      notify();
    }
    end(200);
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return server;
}

// Collapse events during a cycle and limit wake frequency. A quiet shop still
// gets the periodic reconciliation. This does not start a second writer.
export function signals() {
  let pending = false,
    wake;
  return {
    notify() {
      pending = true;
      wake?.();
    },
    wait(interval = 900000, minimum = 60000) {
      return new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          wake = null;
          pending = false;
          resolve();
        };
        let timer = setTimeout(() => {
          if (pending) return finish();
          wake = finish;
          timer = setTimeout(finish, Math.max(0, interval - minimum));
        }, minimum);
      });
    },
  };
}

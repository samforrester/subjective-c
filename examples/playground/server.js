import { stageToday } from "../shopify/handoff.js";
import { admin, snapshot } from "../shopify/admin.js";
import { canvasHTML } from "./canvas/bundle.js";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { validateJourney } from "@subjective-c/core";
import { buildProduct } from "./product.js";

const files = new Set(["index.html", "app.js", "product.js", "styles.css"]);
const mime = { js: "text/javascript", css: "text/css", html: "text/html" };

export function playground({ propose, shopify, stage } = {}) {
  return createServer(async (request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify(value));
    };
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    const path = request.url.split("?")[0].slice(1) || "index.html";
    if (
      shopify &&
      (["api/shopify/snapshot", "api/shopify/forecast"].includes(path) ||
        (stage && path === "api/shopify/today"))
    ) {
      const host = "127.0.0.1:" + request.socket.localPort;
      if (
        request.method !== "POST" ||
        request.headers.host !== host ||
        request.headers.origin !== "http://" + host ||
        request.headers["content-type"] !== "application/json"
      )
        return send(403, null);
      if (path === "api/shopify/today") {
        let body = "";
        request.setEncoding("utf8");
        try {
          for await (const chunk of request) {
            body += chunk;
            if (body.length > 4096) return send(413, null);
          }
          const input = JSON.parse(body);
          if (input.shop !== shopify.domain) return send(400, null);
          const { id } = await stage(input.brief);
          return send(201, { id });
        } catch {
          return send(400, null);
        }
      }
      try {
        const data = await snapshot(shopify);
        if (path === "api/shopify/forecast") {
          const series = await shopify.sales(Date.now());
          data.series = data.rows.map((r) => [r.id, series.get(r.id) ?? Array(56).fill(0)]);
        }
        try {
          const last = JSON.parse(
            await readFile(".shopify-state/" + shopify.domain + "/report.json", "utf8"),
          );
          data.last = {
            at: last.at,
            apply: last.apply,
            actions: last.actions.length,
            exceptions: last.exceptions.length,
            verified: last.actions.filter((a) => a.status === "verified").length,
            orders: last.orders.length,
            spend: last.spend,
          };
        } catch {
          /* A first sync has no operator history. */
        }
        return send(200, data);
      } catch {
        return send(502, { error: "Sync failed. Check Shopify credentials, scopes and USD store currency." });
      }
    }
    if ((path === "canvas" || path === "store") && request.method === "GET") {
      try {
        const live = shopify && path === "store";
        const page = await canvasHTML(path === "store");
        const html = live
          ? page.replace(
              "<head>",
              '<head><meta name="shopify-sync" content="enabled">' +
                (stage ? '<meta name="today-handoff" content="enabled">' : ""),
            )
          : page;
        response.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            (live ? "connect-src 'self'; " : "") +
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          "Cache-Control": "no-store",
        });
        return response.end(html);
      } catch (error) {
        console.error(error);
        return send(500, "Unable to build canvas");
      }
    }
    if (path === "api/propose" && request.method === "POST" && propose) {
      if (
        request.headers.origin !== "http://127.0.0.1:" + request.socket.localPort ||
        request.headers["content-type"] !== "application/json"
      )
        return send(403, null);
      let body = "";
      request.setEncoding("utf8");
      let config, goal;
      try {
        for await (const chunk of request) {
          body += chunk;
          if (body.length > 32000) return send(413, null);
        }
        const input = JSON.parse(body);
        goal = input.goal;
        if (typeof goal !== "string" || !goal.trim() || goal.length > 1024) return send(400, null);
        config = buildProduct(input.source).catalog;
      } catch {
        return send(400, null);
      }
      const controller = new AbortController();
      response.on("close", () => controller.abort());
      try {
        const plan = await propose({
          config,
          request: goal,
          abortSignal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        });
        return send(200, plan === null ? null : validateJourney(plan, config));
      } catch {
        return send(502, null);
      }
    }
    if (request.method !== "GET") return send(405, null);
    if (path === "api/settings") return send(200, { remote: Boolean(propose) });
    const file =
      path === "purify.js"
        ? "../../node_modules/dompurify/dist/purify.es.mjs"
        : files.has(path)
          ? path
          : /^packages\/core\/src\/[a-z]+\.js$/.test(path)
            ? "../../" + path
            : null;
    if (!file) return send(404, null);
    try {
      const content = await readFile(new URL(file, import.meta.url));
      response.writeHead(200, { "Content-Type": mime[path.split(".").pop()] + "; charset=utf-8" });
      response.end(content);
    } catch {
      send(404, null);
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const preview = process.argv.includes("--preview");
  const model = !preview && process.env.SUBJECTIVE_MODEL;
  let propose;
  if (model) {
    if (!process.env.AI_GATEWAY_API_KEY)
      throw new Error("Set AI_GATEWAY_API_KEY or unset SUBJECTIVE_MODEL to run locally.");
    const { proposeJourney } = await import("../ai-sdk/propose.js");
    propose = (options) => proposeJourney({ ...options, model });
  }
  const shopify = !preview && process.env.SHOPIFY_SHOP ? admin(process.env) : undefined;
  const stage =
    shopify && process.env.SHOPIFY_TODAY === "1"
      ? async (brief) => {
          const result = await stageToday(".shopify-state/" + shopify.domain, shopify.domain, brief);
          console.log("Today workflow", shopify.domain, JSON.stringify(result.steps), "--today=" + result.id);
          return result;
        }
      : undefined;
  const server = playground({ propose, shopify, stage });
  server.listen(preview ? 3000 : Number(process.env.PORT ?? 4321), preview ? "0.0.0.0" : "127.0.0.1", () => {
    console.log("Subjective C playground • http://127.0.0.1:" + server.address().port);
  });
}

import DOMPurify from "/purify.js";
import { planJourney, validateJourney, createViewMemory } from "/packages/core/src/index.js";
import { buildProduct, briefs, views, parseGoal } from "./product.js";

const $ = (selector) => document.querySelector(selector);
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const dialog = $("dialog");
function show(title, markup) {
  $("#heading").textContent = title;
  $("#body").replaceChildren(DOMPurify.sanitize(markup, { RETURN_DOM_FRAGMENT: true }));
  dialog.showModal();
}
$("#close").onclick = () => dialog.close();

let productSource;
let product, active, pending, sequence;
let preferences = { enabled: false };
let memory;
function updateMemory(operation) {
  try {
    memory ??= createViewMemory(
      localStorage,
      "subjective-c:playground:views:v1",
      views.map((v) => v.id),
    );
    operation?.(memory);
    preferences = memory.snapshot();
  } catch {
    preferences = { enabled: false };
    $("#error").textContent = "Browser storage unavailable. Check site settings to manage saved preferences.";
  }
  $("#memory").textContent = preferences.enabled ? "Memory on" : "Memory off";
}
$("#memory").onclick = () => {
  updateMemory();
  show(
    "View memory",
    `<p>When enabled, this browser remembers the last ten views you explicitly choose with “Use view” across playground briefs. It highlights your most frequent choice on load. Your brief, records and assistant requests stay out of memory.</p>
    ${preferences.enabled ? views.map((v) => `<p>${v.label} · ${preferences.counts[v.id] || 0} choices</p>`).join("") : ""}
    <button class="primary" id="consent">${preferences.enabled ? "Forget choices and turn off" : "Enable memory"}</button>`,
  );
  $("#consent").onclick = () => {
    updateMemory((store) => (preferences.enabled ? store.forget() : store.enable()));
    dialog.close();
    highlight();
  };
};

const state = {};
function highlight() {
  for (const view of views) {
    const panel = $("#" + view.id);
    panel.classList.toggle("active", view.id === active);
    panel.querySelector(".use").setAttribute("aria-pressed", view.id === active);
    panel.querySelector(".favorite").hidden = view.id !== preferences.preferred;
  }
}
function select(id, remember = false) {
  active = id;
  if (remember) updateMemory((store) => store.choose(id));
  highlight();
  $("#shared").textContent =
    product.items.length + " shared records　·　" + views.find((v) => v.id === active).label + " selected";
}
function resetSuggestion() {
  pending?.abort();
  sequence = null;
  $("#suggestions").replaceChildren();
}
function compile(value) {
  let next;
  try {
    next = buildProduct(value);
  } catch (error) {
    $("#error").textContent = error.message;
    return;
  }
  resetSuggestion();
  goal.value = "";
  productSource = value;
  product = next;
  $("#error").textContent = "";
  $("textarea").value = value;
  $("textarea").rows = value.includes("\n## Records") ? 6 : 2;
  const panels = product.panels
    .map(({ view, variant }, index) => {
      state[view.id] = { query: "", saved: false, sort: false };
      return `<section class="panel" data-panel="${view.id}" aria-label="${view.label}">
      <div class="who"><span class="symbol" aria-hidden="true">${["✳", "◐", "⌘"][index]}</span>
      <div><h2>${view.label}</h2><small>${variant.context.device} · ${variant.composition.collection}</small></div>
      <button class="use">Use view</button></div>
      <div class="surface">
        <div class="bar"><strong>${escape(product.manifest.name)}</strong><small class="favorite" hidden>Preferred</small></div>
        <h3>${escape(product.manifest.domain.plural)}</h3>
        ${view.id === "guided" ? "<p>Open a record to explore it. Save the ones you want to revisit.</p>" : ""}
        <div class="tools">${product.supported
          .map((c) =>
            c.kind === "search"
              ? `<input type="search" aria-label="Search" placeholder="Search">`
              : `<button data-action="${c.kind}" ${c.kind === "create" ? "" : 'aria-pressed="false"'}>${escape(c.kind === "filter" ? "Saved only" : c.kind === "sort" ? "Sort A–Z" : c.label)}</button>`,
          )
          .join("")}</div>
        <div class="records ${variant.composition.collection}"></div>
      </div>
      <button class="explain">Why this view?　↗</button>
    </section>`;
    })
    .join("");
  $("#views").replaceChildren(DOMPurify.sanitize(panels, { RETURN_DOM_FRAGMENT: true }));
  for (const panel of document.querySelectorAll("#views [data-panel]")) panel.id = panel.dataset.panel;
  for (const { view, variant } of product.panels) {
    const panel = $("#" + view.id);
    panel.querySelector(".use").onclick = () => {
      select(view.id, true);
      panel.scrollIntoView({ block: "nearest" });
    };
    panel.querySelector(".explain").onclick = () =>
      show(
        view.label,
        `<p>${view.description}</p><p>${escape(variant.density)} density · ${escape(variant.composition.copyMode)} copy</p><p>Collection component: ${view.form}. The same records and available actions are shared across all three views.</p>`,
      );
    const search = panel.querySelector("input");
    if (search)
      search.oninput = () => {
        state[view.id].query = search.value;
        records(view.id);
      };
    panel
      .querySelectorAll("[data-action]")
      .forEach((button) => (button.onclick = () => perform(view.id, button.dataset.action)));
  }
  redraw();
  select(preferences.preferred || "guided");
  $("#status").textContent = product.unsupported.length
    ? "Outside this demo’s action set: " + product.unsupported.map((c) => c.label).join(", ")
    : "Edits are shared across views until you compile again or reload.";
}
function records(id) {
  const local = state[id];
  const items = product.items.filter(
    (item) =>
      (!local.saved || item.saved) && item.name.toLowerCase().includes(local.query.trim().toLowerCase()),
  );
  if (local.sort) items.sort((a, b) => a.name.localeCompare(b.name));
  const container = $("#" + id + " .records");
  const buttons = items.map(
    (item) =>
      `<button data-item="${item.id}"><span class="art art${item.id % 6}" aria-hidden="true"></span><span>${escape(item.name)}</span><span aria-label="${item.saved ? "Saved" : "Unsaved"}">${item.saved ? "★" : "☆"}</span></button>`,
  );
  container.innerHTML = !items.length
    ? "<p>No matches. Change your search or filter.</p>"
    : container.classList.contains("table")
      ? `<table><thead><tr><th>ID</th><th>Name / saved</th></tr></thead><tbody>${buttons.map((button, i) => `<tr><td>${String(items[i].id + 1).padStart(2, "0")}</td><td>${button}</td></tr>`).join("")}</tbody></table>`
      : buttons.join("");
  container.querySelectorAll("[data-item]").forEach(
    (button) =>
      (button.onclick = () => {
        const item = product.items.find((entry) => entry.id === Number(button.dataset.item));
        show(
          item.name,
          `<p>${escape(product.manifest.domain.singular)} #${item.id + 1} · Shared across all views</p><button id="save" class="dark">${item.saved ? "Remove from saved" : "Save record"}</button>`,
        );
        $("#save").onclick = () => {
          item.saved = !item.saved;
          dialog.close();
          redraw();
        };
      }),
  );
}
function redraw() {
  views.forEach((view) => records(view.id));
}
function perform(id, kind, value) {
  const panel = $("#" + id);
  if (kind === "search") {
    const input = panel.querySelector("input");
    if (value) {
      input.value = value;
      input.oninput();
    }
    input.focus();
    return;
  }
  if (kind === "create") {
    show(
      product.supported.find((c) => c.kind === kind).label,
      '<form id="add"><input required autofocus aria-label="Name" maxlength="80" placeholder="Name"><button class="dark">Create</button></form>',
    );
    $("#add input").value = value || "";
    $("#add").onsubmit = (event) => {
      event.preventDefault();
      const name = $("#add input").value.trim();
      if (!name) return;
      product.items.unshift({ id: product.items.length, name, saved: false });
      dialog.close();
      redraw();
      select(id);
      $("#status").textContent = "Created " + name + ". Clear any filters to see all records.";
    };
    return;
  }
  const key = kind === "sort" ? "sort" : "saved";
  state[id][key] = !state[id][key];
  panel.querySelector('[data-action="' + kind + '"]').setAttribute("aria-pressed", state[id][key]);
  records(id);
}

$("#records").onclick = () => {
  const editor = $("textarea");
  if (!/^## +Records[ \t]*$/im.test(editor.value)) {
    editor.value +=
      "\n\n## Records\n" +
      product.items
        .slice(0, 50)
        .map((item) => "- " + item.name)
        .join("\n");
  }
  editor.rows = 9;
  editor.focus();
  editor.scrollTop = editor.scrollHeight;
};
$("#solo").onclick = () => {
  const solo = $("#views").classList.toggle("solo");
  $("#solo").textContent = solo ? "Compare all" : "My view";
  $("#solo").setAttribute("aria-pressed", solo);
};
$("#compile").onsubmit = (event) => {
  event.preventDefault();
  compile($("textarea").value);
};
briefs.forEach((brief, i) => {
  const button = document.createElement("button");
  button.textContent = ["Projects", "Recipes", "Tasks"][i];
  button.onclick = () => compile(brief);
  $("#presets").append(button);
});
$("#canvas").onclick = () => {
  const source = $("textarea").value;
  try {
    if (source !== productSource) throw new Error("Compile your edited brief before opening Canvas.");
    if (product.items.length > 50) throw new Error("Canvas supports up to 50 records.");
    sessionStorage.setItem(
      "subjective-c:handoff",
      JSON.stringify({
        source,
        active,
        items: product.items.map(({ name, saved }) => ({ name, saved })),
      }),
    );
    location.assign("/canvas?from=playground");
  } catch (error) {
    $("#error").textContent = error.message;
  }
};
$("#inspect").onclick = () =>
  show(
    "Compiled output",
    `<p>Inspect the shared manifest, trusted plans and assistant vocabulary.</p><pre>${escape(JSON.stringify({ manifest: product.manifest, panels: product.panels, catalog: product.catalog }, null, 2))}</pre><button id="download" class="dark">Download JSON</button>`,
  );
$("#body").onclick = (event) => {
  if (event.target.id !== "download") return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([$("pre").textContent], { type: "application/json" }));
  link.download = "subjective-plans.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

const goal = $("#goal");
const remote = $("#remote input");
const output = $("#suggestions");
fetch("/api/settings")
  .then((r) => r.json())
  .then((settings) => {
    $("#remote").hidden = !settings.remote;
  })
  .catch(() => {});
goal.oninput = remote.onchange = resetSuggestion;
$("#example").onclick = () => {
  goal.value = "mobile then " + (product.supported.find((c) => c.kind === "search")?.kind || "expert");
  $("#ask").requestSubmit();
};
$("#ask").onsubmit = async (event) => {
  event.preventDefault();
  resetSuggestion();
  const controller = (pending = new AbortController());
  output.textContent = "Planning…";
  try {
    const { request, args } = parseGoal(goal.value);
    let raw;
    if (remote.checked) {
      const response = await fetch("/api/propose", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: product.manifest.source.text, goal: request }),
      });
      if (!response.ok) throw new Error();
      raw = await response.json();
    } else raw = planJourney(request, product.catalog);
    if (controller.signal.aborted) return;
    if (!raw) {
      output.textContent =
        "No clear match. Separate steps with “then”. Available: " +
        product.catalog.intents.map((i) => i.label).join(", ");
      return;
    }
    sequence = validateJourney(raw, product.catalog).steps;
    if (
      args.some(
        (arg, i) =>
          arg &&
          (sequence.length !== args.length ||
            !product.supported.some((c) => c.id === sequence[i] && c.kind === arg.kind)),
      )
    ) {
      throw new Error("Mismatched argument");
    }
    output.innerHTML =
      sequence
        .map(
          (id, i) =>
            `<button data-step="${i}" ${i ? "disabled" : ""}>${i + 1}. ${escape(product.catalog.intents.find((entry) => entry.id === id).label)}${args[i] ? " “" + escape(args[i].text) + "”" : ""}</button>`,
        )
        .join("") + '<button id="dismiss">Dismiss</button>';
    $("#dismiss").onclick = resetSuggestion;
    output.querySelectorAll("[data-step]").forEach(
      (button, index) =>
        (button.onclick = () => {
          const id = sequence[index];
          const action = product.supported.find((c) => c.id === id);
          if (action) {
            perform(active, action.kind, args[index]?.text);
            if (action.kind === "sort" || action.kind === "filter") {
              $("#" + active + " [data-action=" + action.kind + "]").focus();
            }
          } else {
            select(id);
            $("#" + id + " .use").focus();
          }
          button.disabled = true;
          button.textContent += " ✓";
          button.nextElementSibling.disabled = false;
        }),
    );
  } catch (error) {
    if (!controller.signal.aborted && error.message.startsWith("Use ")) {
      output.textContent = error.message;
      return;
    }
    if (!controller.signal.aborted)
      output.textContent = "Could not validate a plan. Try local mode or a different goal.";
  }
};
updateMemory();
compile(briefs[0]);

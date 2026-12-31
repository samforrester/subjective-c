import { normalizeAdaptationConfig } from "./adaptation.js";

// The host supplies supported action IDs. Only expose operations reachable
// in every participating plan, without ever forwarding action payloads.
export function createAssistantCatalog(plans, views, actions) {
  if (!plans.length || plans.some((plan) => plan.manifestHash !== plans[0].manifestHash)) {
    throw new TypeError("Expected plans for one manifest.");
  }
  const shared = actions.filter((action) =>
    plans.every(
      (plan) =>
        plan.reachableCapabilities.includes(action.id) &&
        plan.actions.some((entry) => entry.id === action.id && !entry.destructive && !entry.permission),
    ),
  );
  return normalizeAdaptationConfig({ storage: "none", intents: [...views, ...shared] });
}

// A short, inspectable vote history. Store only host IDs, never user text.
// Ties go to the most recent choice.
export function createViewMemory(storage, key, ids) {
  const allowed = new Set(ids);
  if (!key || !allowed.size) throw new TypeError("Expected a storage key and view IDs.");
  function read() {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    try {
      const value = JSON.parse(raw);
      if (value?.version === 1 && Array.isArray(value.choices)) {
        return value.choices.slice(-10).filter((id) => allowed.has(id));
      }
    } catch {
      /* Corrupt storage must not imply consent. */
    }
    return null;
  }
  function write(choices) {
    storage.setItem(key, JSON.stringify({ version: 1, choices }));
  }
  return {
    enable() {
      if (read() === null) write([]);
    },
    forget() {
      storage.removeItem(key);
    },
    choose(id) {
      if (!allowed.has(id)) throw new TypeError("Unknown view.");
      const choices = read();
      if (choices) write([...choices.slice(-9), id]);
    },
    snapshot() {
      const choices = read();
      const counts = new Map();
      let preferred = null;
      for (const id of choices || []) {
        counts.set(id, (counts.get(id) || 0) + 1);
        if (counts.get(id) >= (counts.get(preferred) || 0)) preferred = id;
      }
      return { enabled: choices !== null, preferred, counts: Object.fromEntries(counts) };
    },
  };
}

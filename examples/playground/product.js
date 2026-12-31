import {
  compileSubjective,
  createAssistantCatalog,
  createSubjectivePlan,
  createVariant,
} from "../../packages/core/src/index.js";

export const briefs = [
  "# Forma\nA project tracker for a design studio. Create, search, filter and sort projects.",
  "# Mise\nA calm recipe collection for home cooks. Add, search and filter recipes.",
  "# Rally\nA shared task list for a small team. Create, search and sort tasks.",
];

export const views = [
  {
    id: "guided",
    label: "First visit",
    description: "Show a visual introduction and helpful prompts.",
    keywords: ["beginner", "learn", "novice", "guide", "visual", "cards"],
    experience: "novice",
    device: "desktop",
    form: "grid",
    interpretation: "sutro-fog",
  },
  {
    id: "focus",
    label: "On the go",
    description: "Use a focused, touch-friendly list.",
    keywords: ["mobile", "phone", "touch", "list", "simple"],
    experience: "returning",
    device: "mobile",
    form: "rows",
    interpretation: "ferry-tide",
  },
  {
    id: "expert",
    label: "Power user",
    description: "Compare more records in a dense table.",
    keywords: ["compact", "dense", "table", "keyboard", "compare"],
    experience: "expert",
    device: "desktop",
    form: "table",
    interpretation: "muni-control",
  },
];

const actions = {
  search: ["find", "look", "locate"],
  create: ["add", "new", "make"],
  filter: ["shortlist", "saved", "favorites", "starred"],
  sort: ["alphabetical", "order", "alphabetize"],
};

const samples = {
  Project: [
    "Brand system",
    "Summer campaign",
    "Website refresh",
    "Art direction",
    "Field notes",
    "Print collection",
  ],
  Recipe: ["Lemon risotto", "Peach salad", "Sesame noodles", "Olive cake", "Tomato soup", "Spring rolls"],
  Task: ["Sketch wireframes", "Review prototypes", "Plan launch", "Test forms", "Write copy", "Send invites"],
};

export function buildProduct(source) {
  if (!source.trim() || source.length > 4096) throw new Error("Enter a brief of up to 4,096 characters.");
  // Explicit demo records are data. Keep them out of capability inference.
  const [brief, records] = source.split(/^## +Records[ \t]*$/im);
  if (!brief.trim()) throw new Error("Describe a product above the Records section.");
  const supplied = records
    ?.split("\n")
    .map((line) => line.trim().replace(/^[-*] +/, ""))
    .filter(Boolean);
  if (supplied && (!supplied.length || supplied.length > 50 || supplied.some((name) => name.length > 80))) {
    throw new Error("Use 1–50 records with up to 80 characters per name.");
  }
  const manifest = compileSubjective(brief.trim());
  const panels = views.map((view) => {
    const context = {
      experience: view.experience,
      device: view.device,
      input: view.device === "mobile" ? "touch" : "keyboard",
    };
    // Use actual seeded variants matching our three available collection renderers.
    for (let index = 0; index < 64; index++) {
      const variant = createVariant(manifest, {
        seed: manifest.source.hash + ":" + index,
        context,
        interpretation: view.interpretation,
        novelty: 0.65,
      });
      if (
        variant.composition.collection === view.form &&
        (view.id !== "expert" || variant.density === "compact")
      ) {
        return { view, variant, plan: createSubjectivePlan(manifest, variant) };
      }
    }
    throw new Error("No matching variant for " + view.label);
  });
  const supported = manifest.capabilities.filter((c) => Object.hasOwn(actions, c.kind));
  const catalog = createAssistantCatalog(
    panels.map((p) => p.plan),
    views,
    supported.map((c) => ({
      id: c.id,
      label: c.label,
      description: c.kind + " records",
      keywords: [c.kind, ...actions[c.kind]],
    })),
  );
  const names =
    supplied ||
    samples[manifest.domain.singular] ||
    Array.from({ length: 6 }, (_, i) => manifest.domain.singular + " 0" + (i + 1));
  const items = names.map((name, id) => ({ name, id, saved: !supplied && (id === 1 || id === 3) }));
  return {
    manifest,
    panels,
    catalog,
    items,
    supported,
    unsupported: manifest.capabilities.filter((c) => !supported.includes(c) && c.kind !== "browse"),
  };
}

// Quoted values belong to the user. Keep them client-side even for model
// proposals, and bind them only to the matching action in the same position.
export function parseGoal(input) {
  const values = [];
  const request = input.replace(/["“]([^"”\n]{1,80})["”]/g, (match, text, offset) => {
    values.push({ text: text.trim(), offset });
    return " ".repeat(match.length);
  });
  if (/["“”]/.test(request)) throw new Error("Use paired quotes around 1–80 characters.");
  const clauses = request.split(/\b(?:then|followed by|after that)\b|→/i);
  let start = 0;
  const args = clauses.map((clause) => {
    start = request.indexOf(clause, start);
    const here = values.filter((v) => v.offset >= start && v.offset < start + clause.length);
    start += clause.length;
    if (!here.length) return null;
    const search = /\b(search|find|locate)\b/i.test(clause);
    const create = /\b(add|new|create)\b/i.test(clause);
    if (search === create || here.length > 1 || !here[0].text)
      throw new Error("Use one quoted value per search or create step.");
    return { kind: search ? "search" : "create", text: here[0].text };
  });
  return { request: request.trim(), args };
}

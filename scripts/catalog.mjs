export class InvalidListing extends Error {}

export function check(condition, message) {
  if (!condition) throw new InvalidListing(message);
}

export function packageName(name) {
  check(typeof name === "string" && name.length <= 214 &&
    /^@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/.test(name),
    "Provide a scoped npm package name without a version, tag or URL.");
  const [scope, leaf] = name.split("/");
  check(scope !== "@asterism-app", "The @asterism-app scope is reserved for the framework.");
  check(scope === "@asterism-plugins" || /^asterism-.+/.test(leaf),
    "Use your own scope and the asterism- package prefix.");
  return name;
}

// Issue Forms emit Markdown headings from their field labels. Ignore unrelated issues and PRs.
export function requestFor(issue) {
  if (issue.pull_request) return;
  const match = /^### (Register|Refresh) npm package\r?\n([\s\S]*)$/.exec(issue.body?.trim() ?? "");
  if (match) return { action: match[1], name: match[2].trim(), number: issue.number };
}

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function localized(value, catalogs) {
  if (text(value)) return { en: value.trim() };
  check(value?.kind === "message" && text(value.id) && text(value.owner) && text(value.defaultMessage),
    "Provide a display name and description as text or Asterism messages.");
  const result = { [locale(value.sourceLocale)]: value.defaultMessage.trim() };
  for (const [tag, messages] of catalogs) {
    if (text(messages[value.id])) result[tag] = messages[value.id].trim();
  }
  return result;
}

export function locale(tag) {
  try {
    if (typeof tag === "string") return Intl.getCanonicalLocales(tag)[0];
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
  throw new InvalidListing("Invalid language tag in the plugin manifest.");
}

export function searchKeywords(pkg) {
  check(Array.isArray(pkg.keywords) && pkg.keywords.every(text) && pkg.keywords.includes("asterism-plugin"),
    "Include the exact keyword `asterism-plugin` in the published package.json keywords array.");
  return [...new Set(pkg.keywords.map(k => k.trim()).filter(k => k !== "asterism-plugin"))];
}

export function listing(pkg, catalogs) {
  const name = packageName(pkg.name);
  const plugin = pkg.asterism;
  check(typeof plugin?.id === "string" && /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/.test(plugin.id),
    "Provide a valid dotted asterism.id.");
  check(!plugin.id.startsWith("asterism.") || name.startsWith("@asterism-plugins/"),
    "The asterism. plugin ID prefix is reserved for official plugins.");
  const author = typeof pkg.author === "string" ? pkg.author.split(/[<(]/, 1)[0] : pkg.author?.name;
  return {
    name, id: plugin.id,
    title: localized(plugin.displayName, catalogs),
    description: localized(plugin.description ?? pkg.description, catalogs),
    ...(text(author) && { author: author.trim() }),
    keywords: searchKeywords(pkg),
  };
}

export class Catalog {
  #packages = new Map();
  #owners = new Map();

  constructor({ plugins }) {
    for (const entry of plugins) {
      check(!this.#packages.has(entry.name) && !this.#owners.has(entry.id), "Duplicate catalog identity.");
      this.#packages.set(entry.name, entry);
      this.#owners.set(entry.id, entry.name);
    }
  }

  async review({ action, name }, load, now) {
    packageName(name);
    const previous = this.#packages.get(name);
    if (action === "Register" && previous) return "Already listed. Use the refresh form to update the listing.";
    check(action !== "Refresh" || previous, "This package is not listed. Register it first.");
    const entry = await load(name);
    check(entry.name === name, "The published package name does not match this request.");
    check(!previous || previous.id === entry.id, "A refresh cannot change the registered plugin ID.");
    check(previous || !this.#owners.has(entry.id), "Another package already uses this plugin ID.");
    this.#packages.set(name, { ...entry, registeredAt: previous?.registeredAt ?? now });
    this.#owners.set(entry.id, name);
    return previous ? "Listing refreshed from npm." : "Plugin registered.";
  }

  toJSON() {
    const plugins = [...this.#packages.values()].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    return { plugins };
  }
}

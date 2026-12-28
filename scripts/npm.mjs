import { spawnSync } from "node:child_process";
import { check, InvalidListing, listing, locale, packageName, searchKeywords } from "./catalog.mjs";

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readPath(path) {
  check(typeof path === "string" && !/[\\:\0\r\n*?[\]]/.test(path) &&
    path.split("/").every(part => part && part !== "." && part !== ".."),
    "Use portable package-relative paths for plugin files.");
  return path;
}

// Read named files on stdout only. No extraction, dependency resolution or lifecycle scripts.
export function inspectArchive(bytes, name, version) {
  function tar(...args) {
    const result = spawnSync("tar", args, { input: bytes, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    if (result.error) throw result.error;
    check(result.status === 0, "Cannot read the published npm archive.");
    return result.stdout;
  }
  const files = new Set(tar("-tzf", "-").split("\n"));
  function json(path, label = path) {
    const file = `package/${readPath(path)}`;
    check(files.has(file), `The archive is missing ${label}.`);
    const content = tar("-xOzf", "-", file);
    try {
      const value = JSON.parse(content);
      check(record(value), `Expected a JSON object in ${label}.`);
      return value;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new InvalidListing(`Invalid JSON in ${label}.`);
    }
  }

  const pkg = json("package.json");
  check(pkg.name === name && pkg.version === version, "Archive identity differs from npm metadata.");
  const translations = new Map();
  if (pkg.asterism?.i18n !== undefined) {
    const catalogs = pkg.asterism.i18n?.catalogs;
    check(record(catalogs), "Invalid i18n.catalogs.");
    for (const [tag, path] of Object.entries(catalogs)) {
      const key = locale(tag);
      check(!translations.has(key), "Duplicate catalog language.");
      check(typeof path === "string", "Expected a catalog file path.");
      translations.set(key, json(path.replace(/^\.\//, ""), "a translation catalog"));
    }
  }
  const entry = listing(pkg, translations);
  const artifact = json("dist/artifact.json");
  check(artifact.id === entry.id, "The built plugin ID differs from asterism.id.");
  check(artifact.format === 2 && Array.isArray(artifact.stylesheets) &&
    record(artifact.public?.runtime) && record(artifact.public?.renderer) &&
    Array.isArray(artifact.imports?.runtime) && Array.isArray(artifact.imports?.renderer),
    "Include a completed Asterism format 2 build.");
  const paths = [
    ...[artifact.runtime, artifact.storage, artifact.renderer].filter(path => path !== undefined),
    ...Object.values(artifact.public.runtime), ...Object.values(artifact.public.renderer), ...artifact.stylesheets,
  ];
  for (const path of paths) {
    check(files.has(`package/dist/${readPath(path)}`), "The archive is missing a declared build output.");
  }
  return entry;
}

const registry = "https://registry.npmjs.org";
export async function readPublished(name) {
  const response = await fetch(`${registry}/${encodeURIComponent(packageName(name))}/latest`, { redirect: "error" });
  check(response.status !== 404, "No public npm release tagged latest was found.");
  if (!response.ok) throw new Error(`npm metadata: HTTP ${response.status}`);
  const pkg = await response.json();
  check(pkg.name === name && !pkg.private && !pkg.deprecated, "Publish a public, non-deprecated release.");
  // Check opt-in before downloading an archive, then read the listing from the release itself.
  searchKeywords(pkg);
  const url = new URL(pkg.dist.tarball);
  check(url.origin === registry, "Use a public npm registry tarball.");
  const archive = await fetch(url, { redirect: "error" });
  if (!archive.ok) throw new Error(`npm archive: HTTP ${archive.status}`);
  return inspectArchive(Buffer.from(await archive.arrayBuffer()), name, pkg.version);
}

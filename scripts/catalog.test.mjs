import assert from "node:assert/strict";
import test from "node:test";
import { Catalog, InvalidListing, listing, packageName, requestFor } from "./catalog.mjs";

const name = "@alice/asterism-notes";
const entry = { name, id: "alice.notes", title: { en: "Notes" }, description: { en: "Take notes" }, keywords: [] };
const first = "2026-01-01T01:00:00Z";
const later = "2026-02-01T01:00:00Z";

test("only a form response can supply a bare package name, including with CRLF line endings", () => {
  const issue = { number: 7, body: `### Register npm package\r\n\r\n${name}\r\n` };
  assert.deepEqual(requestFor(issue), { action: "Register", name, number: 7 });
  assert.equal(requestFor({ ...issue, pull_request: {} }), undefined);
  assert.equal(requestFor({ body: "### Report\n\n" + name }), undefined);
  for (const suffix of ["@1", "\n### Extra", "/other", "?tag=latest"]) {
    assert.throws(() => packageName(requestFor({ body: issue.body.trim() + suffix }).name), InvalidListing);
  }
});

test("refresh replaces display data but cannot change identity or the original registration date", async () => {
  const catalog = new Catalog({ plugins: [{ ...entry, registeredAt: first }] });
  const request = { action: "Refresh", name };
  await assert.rejects(catalog.review(request, () => ({ ...entry, id: "alice.other" }), later), /cannot change/);
  assert.equal(catalog.toJSON().plugins[0].id, "alice.notes");
  await catalog.review(request, () => ({ ...entry, author: "Alice" }), later);
  assert.deepEqual(catalog.toJSON().plugins, [{ ...entry, author: "Alice", registeredAt: first }]);
});

test("registration reserves a runtime ID immediately, even within one batch", async () => {
  const catalog = new Catalog({ plugins: [] });
  const second = "@bob/asterism-notes";
  await catalog.review({ action: "Register", name }, () => entry, first);
  await assert.rejects(catalog.review({ action: "Register", name: second },
    () => ({ ...entry, name: second }), first), /already uses/);
  assert.deepEqual(catalog.toJSON().plugins.map(p => p.name), [name]);
});

test("a community package must opt in explicitly and cannot claim an official ID", () => {
  const pkg = { name, description: "Notes", keywords: ["asterism-plugins"], asterism: { id: "alice.notes", displayName: "Notes" } };
  assert.throws(() => listing(pkg, new Map()), /exact keyword/);
  pkg.keywords = ["asterism-plugin"];
  pkg.asterism.id = "asterism.notes";
  assert.throws(() => listing(pkg, new Map()), /reserved/);
});

test("listing selects only the referenced translations and excludes contact details and the opt-in keyword", () => {
  const pkg = {
    name, author: "Alice <alice@example.org>", keywords: ["asterism-plugin", "notes", "notes"],
    description: "Take notes",
    asterism: {
      id: "alice.notes",
      displayName: { kind: "message", owner: "alice.notes", sourceLocale: "en", id: "title", defaultMessage: "Notes" },
    },
  };
  const result = listing(pkg, new Map([["zh-Hans", { title: "笔记", other: "其他" }]]));
  assert.deepEqual(result.title, { en: "Notes", "zh-Hans": "笔记" });
  assert.deepEqual(result.description, { en: "Take notes" });
  assert.equal(result.author, "Alice");
  assert.deepEqual(result.keywords, ["notes"]);
});

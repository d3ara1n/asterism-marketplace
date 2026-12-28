# Asterism Marketplace

A static, searchable catalog of npm plugins for [Asterism](https://asterism.dearain.dev/).
[Browse the index](https://d3ara1n.github.io/asterism-marketplace/index.json) ·
[Register a plugin](https://github.com/d3ara1n/asterism-marketplace/issues/new?template=register.yml) ·
[Refresh a listing](https://github.com/d3ara1n/asterism-marketplace/issues/new?template=refresh.yml)

Anyone can nominate a package. The publisher opts in through npm, and the issue supplies only the package name.
Automated checks read the published archive without installing dependencies or running plugin code.
A listing is not a security review, an endorsement, or a guarantee that a particular release works with your host.

## Listing requirements

1. Publish a public, non-deprecated npm release under the `latest` tag. Use your own scope and an `asterism-` prefix, for example `@alice/asterism-notes`. The `@asterism-app` scope is reserved for the framework. Only `@asterism-plugins` packages may use an `asterism.` runtime ID.
2. Include the exact keyword `asterism-plugin` in the `keywords` array of the published `package.json`. Other keywords help people find your plugin.
3. Provide a unique `asterism.id`, `asterism.displayName` and either `asterism.description` or a package `description`. Plain strings are treated as English. For Asterism message descriptors, ship the JSON catalogs declared in `asterism.i18n.catalogs` to include translated text. Set `author` to display an author name.
4. Ship the completed Asterism build, including `dist/artifact.json` (format 2) and its declared entry points, public modules and stylesheets. The artifact ID must match `asterism.id`.

Use the **Register** form once. For display changes, publish the new metadata and submit **Refresh** with the same package name. Both forms accept a bare npm package name, not a URL, tag or version. Keep the generated heading intact. A refresh preserves the plugin ID and registration date. **No request is needed for an ordinary version update.**

The daily review runs at 17:23 UTC (01:23 the following day in Shanghai), subject to GitHub scheduling delays. Invalid requests receive an explanation and are closed. After correcting the package or name, submit a new request. Temporary service errors leave requests open for the next run.

For removal, identity disputes or reports, [open a regular issue](https://github.com/d3ara1n/asterism-marketplace/issues/new) for a maintainer. Removing a keyword or unpublishing a package does not update the catalog automatically.

## Reading the catalog

`index.json` contains a `plugins` array ordered by npm name. Each entry has:

| Field | Meaning |
| --- | --- |
| `name` | Unique scoped npm package name. Use it for npm lookups. |
| `id` | Unique Asterism runtime identity. Match it against installed plugins. |
| `title`, `description` | Language tags mapped to plain display strings. Each includes its source text. |
| `author` | Optional display name, not a verified identity. |
| `keywords` | Search terms, excluding the opt-in marker. |
| `registeredAt` | First registration time in UTC, not the release date. |

Clients can cache this single file and search it locally. Treat display text as third-party content. Fetch release details, downloads and documentation separately from npm or the publisher. Check compatibility and installed versions in the host. The catalog does not mirror packages or track new releases.

## Operations

- Run **Actions → Sync plugin requests → Run workflow** on `main` for an immediate batch. It processes open requests in creation order, not the whole catalog. It ignores pull requests and unrelated issues. The workflow commits only changed catalog data, then replies to processed issues. Review failed runs for deferred requests. GitHub can disable schedules in inactive public repositories; re-enable the schedule in Actions if necessary.
- The repository uses GitHub Pages with **GitHub Actions** as its source. Human pushes changing the catalog or landing page deploy automatically. The sync workflow calls the publisher directly after a bot push. Run **Publish catalog** manually on `main` to republish without processing issues.
- For a takedown, remove the listing from `index.json` on `main`. Resolve any pending requests for that package as part of the decision. Removal does not uninstall local copies or prohibit future registration.
- Run `node --test` with Node.js 26. Inspection uses the system `tar`. No npm install is needed. `scripts/review.mjs` reads paginated GitHub issue arrays from stdin, writes the local `index.json` and prints proposed replies. Only the workflow pushes changes and closes issues.

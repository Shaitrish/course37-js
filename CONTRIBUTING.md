# Contributing

Thanks for helping. This repository holds three things:

| Folder | Published as |
| --- | --- |
| `packages/sdk` | `@course37/sdk` |
| `packages/create-course37-app` | `create-course37-app` (it also ships `templates/next-student-site`) |
| `templates/next-student-site` | Inside `create-course37-app` |

## Setup

You need Node.js 20.9+, npm, and [Bun](https://bun.sh) (the SDK's tests use `bun test`).

```bash
npm install          # installs both packages
npm run build        # builds the SDK
npm test             # SDK and CLI tests
npm run typecheck
```

### Running the starter site

The starter is installed on its own, not as a workspace, because the styles read the section library from its own `node_modules`:

```bash
npm run build -w @course37/sdk          # the starter uses the local SDK build
cd templates/next-student-site
npm install
cp .env.example .env.local              # add a publishable key from Course37 admin
npm run dev                             # http://localhost:3000
```

Add `http://localhost:3000` to the key's **Allowed websites**.

## Pull requests

1. Keep each pull request to one change, with tests for SDK or CLI behaviour.
2. Run `npm test` and `npm run typecheck`. For starter changes, also run `npm run build` in `templates/next-student-site`.
3. Add a changeset: `npx changeset`. For starter changes, pick `create-course37-app`.

## Releases (maintainers)

Merging to `main` makes the Release workflow open a "Release packages" pull request, which bumps versions and changelogs. Merging that pull request publishes to npm with provenance.

The workflow runs only when the repository variable `NPM_RELEASE` is `true`. npm trusted publishing must also be set up for both packages on npmjs.com:
- **Repository:** `Shaitrish/course37-js`
- **Workflow:** `release.yml`

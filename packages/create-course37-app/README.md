# create-course37-app

Create your school's student website: a Next.js site on your own domain, connected to [Course37](https://course37.com) through its public `/v1` API. You own the code and can change anything.

```bash
npx create-course37-app my-school-site
cd my-school-site
npm run dev        # http://localhost:3000
```

You need Node.js 20.9 or newer (the site runs on Next.js 16) and a **publishable key** (`pk_live_...` or `pk_test_...`) from **Course37 admin → Integrations → Developer API**.

The command:
1. asks for a folder, the API URL and your key;
2. checks the key with Course37 and shows which organization it belongs to;
3. copies the site template and writes `.env.local`;
4. installs dependencies.

`pnpm create course37-app`, `yarn create course37-app` and `bun create course37-app` work too. Each installs with its own package manager.

## Options

| Option | What it does |
| --- | --- |
| `[dir]` | Folder for the site (default `my-course37-site`). It must be new or empty. |
| `--key <pk_...>` | Your publishable key. |
| `--api-url <url>` | Course37 API URL (default `https://api.course37.com`). |
| `--site-url <url>` | Your site's public address, used for SEO links (default `http://localhost:3000`). |
| `--pm <npm\|pnpm\|yarn\|bun>` | Package manager to install with (default: the one that ran the command, else npm). |
| `--no-install` | Don't install dependencies. |
| `-y, --yes` | Ask nothing: use the options given and the defaults. Needs `--key`. |
| `-h, --help` | Show help. |
| `-v, --version` | Show the version. |

To create a site without questions (in a script or CI):

```bash
npx create-course37-app my-school-site --yes --key pk_live_... --site-url https://learn.my-school.com
```

With `--yes`, a key that Course37 rejects stops the command. If Course37 can't be reached, the site is still created and you get a warning.

## What you get

- `app/`: the pages.
- `components/`: the header, footer, sections and other site pieces.
- `app/globals.css`: design tokens (colours, fonts, corner radius). Your Course37 theme is applied on top.
- `README.md`: how the site works, how to change it and how to deploy it.
- `.env.local`: your settings. It stays out of git; set the same variables in your host when you deploy.

| Variable | |
| --- | --- |
| `NEXT_PUBLIC_C37_API_URL` | Course37 API URL. |
| `NEXT_PUBLIC_C37_PUBLISHABLE_KEY` | Your publishable key. It is safe in the browser. |
| `NEXT_PUBLIC_SITE_URL` | Your site's public address. |
| `C37_REVALIDATE_SECONDS` | How often pages re-read your catalog from Course37 (default 60). |

Never put a secret key (`sk_...`) in a `NEXT_PUBLIC_` variable, because Next.js sends those to every visitor's browser. If you want, you can add one as `C37_SECRET_KEY` (server only). It gives student sign-in its own rate-limit budget.

## Checklist in Course37 admin

1. **Integrations → Developer API → "Your own website": choose Headless.** In Hybrid mode your catalog pages work, but student sign-in and the student area need Headless.
2. **Same page → "Allowed websites":** add every address the site runs on, such as `http://localhost:3000` and `https://learn.my-school.com`. Publishable keys only work on these websites.
3. **Website Editor:** publish your home page. Its slug must be `home`.

## If the key check fails

| Code | What to do |
| --- | --- |
| `invalid_api_key` | Copy the key again from Developer API. It may have been revoked or disabled. |
| `api_disabled` | The Developer API is off. Under "Your own website", choose Hybrid or Headless. |
| `organization_inactive` | Your organization is not active. Contact Course37 support. |

If the command says the address "is not the Course37 API", check `--api-url`.

## License

MIT

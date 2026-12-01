# Security

Please report security problems privately. Don't open a public issue.

Use GitHub's private reporting: **Security** tab → **Report a vulnerability**. Include the package and version, what an attacker can do, and steps to reproduce. We aim to reply within a few working days.

## Keys

- Publishable keys (`pk_…`) are meant for browsers. They only work from the websites listed in **Allowed websites** in Course37 admin.
- Secret keys (`sk_…`) are for servers only. Never put one in client code or in a `NEXT_PUBLIC_` variable.
- If a secret key leaks, revoke it in Course37 admin → Integrations → Developer API and create a new one.

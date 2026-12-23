# Using `@engine9/id` with `@engine9/core`

Core is optional. When a Site embeds `@engine9/core`, the browser still
obtains an Identity Token from an identity provider (default: **delegate**).
The Site server verifies that token (JWKS, no shared secret required) and maps
the Domain UNID (`sub`, plus `merged_from` when present) to a warehouse
`person_id` plus **segment** Roles.

A **Core Session** is an optional HMAC cache of those Site-only facts. It is
never required for authentication. Core routes accept either
`X-Engine9-Session` or `Authorization: Bearer <Identity Token>`.

Deploy core first: [core deploy guide](../../core/docs/deploy.md).
On-ramp without a database: [without-core.md](./without-core.md),
[declared-roles.md](./declared-roles.md), [forms.md](./forms.md),
[`demo-id`](../../demo-id). Festival Site with core: [`demo-festival`](../../demo-festival).

## What goes in `@engine9/id`, and what goes in core

**The server decides, the browser shows.**

| Put it in | What |
| --- | --- |
| `@engine9/id` (browser) | The Login widget, soft `data-e9-*` content by Identity Level, the "Change your Delegate information" button. Nothing it hides is secret |
| `@engine9/core` (server) | Sign-in routes (`/api/auth/start`, `/api/auth/callback`), the `e9_session` cookie, `person_id` and roles, and every access decision (`requireRole`: 401 signed out, 403 signed in without access) |

**If your site has a server of its own (pages or API routes that need a
role), the recommended setup is `core: { …, session: 'cookie' }`.** Core then
sets its HttpOnly `e9_session` cookie from every sign-in, the widget's and
the redirect link's alike, and your server gates with `requireRole`. You
write no route that takes the token. Core's guide:
[Sign-in on a site](../../core/docs/sign-in.md). The reference
implementation is [`demo-festival`](../../demo-festival).

The default, `session: 'token'`, keeps the session token in the browser,
where a server gate cannot see it. Use it only on a site with no server
routes of its own, where core's API is the only thing to protect.

Never answer "signed in, but not allowed" by sending the person to log in
again. Delegate returns the address it remembers, at once, and they loop.
Show who they are signed in as, and a change button with
`reason: 'access_denied'`.

## When you need core

Anything involving `person_id`, `person_segment` Roles, gated reads
(`GET /read/:name`), role changes, or `admin` / `people:write` scopes.

## Client helpers

`createEngine9Id({ core: { apiUrl, publicApiKey, session: 'cookie' } })` —
or `mount({ core: { … } })` for the attribute-driven setup — exposes:

- `id.core.login()` — `POST /auth/login` with the Identity Token and an
  `e9publickey_` key (`public` scope). With `session: 'cookie'` it sends
  `cookie: true` and the request's `state`; core sets `e9_session` and
  replies `{ session }`. With `session: 'token'` core replies
  `{ session, token }` and the token is kept in this client's storage.
- `id.core.begin()` — `POST /auth/begin`. With `session: 'cookie'` every
  `requestIdentity()` calls it first, so the token carries a nonce core
  issued to this browser.
- `id.core.me()` — `GET /auth/me`
- `id.core.changeRole(roleId)` — `POST /auth/role` (re-signs the cookie)
- `id.core.logout()` — `POST /auth/logout`. `id.logout()` calls it with
  `session: 'cookie'`.
- `id.core.fetch(path, init)` — adds the public key, and the session header
  with `session: 'token'`

The public key is the `E9_PUBLIC_API_KEY` line that `npx e9core setup` writes
to `.env` (`e9publickey_…`). It is safe in page JavaScript: it can add people
and log in, nothing else.

The [login widget](../README.md#the-login-widget) is the main way to wire
these up. Its `onLogin` runs after every login and email switch, so core
always has the current token; its Role section calls `changeRole`:

```html
<span data-e9-login-widget></span>
<div data-e9-min-level="2" hidden>Logged-in content (soft gate)</div>

<script src="https://unpkg.com/@engine9/id@1/dist/id.iife.js"></script>
<script>
  const id = engine9Id.mount({
    core: { apiUrl: '/api', publicApiKey: 'e9publickey_…', session: 'cookie' },
  });
  const VIP = '5f2ab45c-…'; // segment id (role_id === segment_id)
  const widget = engine9Id.loginWidget({
    id,
    roles: [{ id: VIP, name: 'VIP', requiredAuth: { minLevel: 2 } }],
    async onLogin() {
      const { session } = await id.core.login();
      return { email: session.fields?.email, role: session.roles?.[0] ?? null, level: session.level };
    },
    async onRoleChange(roleId) {
      await id.core.changeRole(roleId);
    },
  });
  // Returning visitor: show the role core already has.
  id.ready.then(() => id.getIdentity() && id.core.me())
    .then((session) => session && widget.update({ role: session.roles?.[0] ?? null }))
    .catch((err) => {
      // Not signed in to core yet is normal. A refused site key is a setup problem: keep it visible.
      if (engine9Id.isSiteKeyRejected(err)) throw err;
    });
</script>
```

Core enforces the role (a real 403); the widget only offers it and locks
roles whose `requiredAuth.minLevel` the visitor does not meet.

**Switch email** matters most with core, because roles often depend on the
email address. Delegate remembers which address a person shares with your
Domain, so logging in again returns the same one. Switch email reopens the
share page so they can pick another. The new token goes through `onLogin`,
which calls `id.core.login()` again and re-reads roles. Core 1.22.0 and
later decide who a sign-in is from the site's list of logins, Delegate
account first, so another address in the same Delegate account stays the
same person and becomes one of their logins
([core: who is signing in](https://github.com/engine9-ai/core/blob/main/auth/README.md#who-is-signing-in-logins-people-deduplication)).
Sign-in needs the login plugin (`@engine9/schemas/login`) in the site's
database, which a site adds on purpose (no edition includes it). Without it, core refuses every
sign-in (`sign_in_off`) and the Login button says so.
When core refuses a sign-in (`login_reassigned`, `login_locked`), the
Login button shows why, with **Sign in with a different address**, and for
`login_reassigned` (the address was first used here with another Delegate
account) **Use a different account** first. Keep
that in the button: do not add a page or link of your own for it. With
`session: 'cookie'` the button also offers **Add a sign-in address**, and
Switch email to an address on another Delegate account asks before it signs
in as that account, because core treats it as another person unless it was
added. On
an access-denied message, add
`<button data-e9-change-delegate data-e9-reason="access_denied">` (or call
`id.changeDelegateInfo({ reason: 'access_denied' })`) so the fix is one
click away. With the reason, Delegate tells the person this Site did not let
them in with the address they shared.

A Site with a server (like [`demo-festival`](../../demo-festival)) passes
the server's session as the widget's `user`; with `session: 'cookie'`, its
`onLogin` is `id.core.login()`. See
[With a server session](../README.md#with-a-server-session).

Core's `/api/auth/*` routes are on whenever the host has `SESSION_SECRET`
(setup writes it). Core takes the JWT `aud` from the page `Origin` header, so
no Domain configuration is needed when the pages and `/api` share a host.

## Roles and `minLevel`

**Segment roles** live in core (`role_id === segment_id`). Example from the
festival demo:

- VIP: scopes `data:read`, `requiredAuth.minLevel = 2`
- Admin: scopes `admin`, `requiredAuth.minLevel = 3`

`requiredAuth.twoFactor` still applies on top of the Identity Level.

Core signs nobody in below Level 2: it asks Delegate for at least Level 2
whatever `minLevel` the client or widget passes, and refuses a lower token
(`level_too_low`). Pass `minLevel: 2` or more to the widget on a core site.

**Declared roles** in `@engine9/id` use the same `requiredAuth` shape for soft
UI before `person_segment` exists. Graduate by setting `segment_id` + `scopes`
and enforcing in core — see [declared-roles.md](./declared-roles.md).

## People form fields

Public register / `POST /people` payloads should use schema field names:
`given_name`, `family_name`, `email`, `email_type` (and optionally `phone`,
`phone_type`). See [forms.md](./forms.md).

## Email on `person`

Core copies a shared email onto the person record only when
`email_verified` is true. Self-asserted emails stay on the token
for display; they do not pollute warehouse identity.

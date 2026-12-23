# Release notes: @engine9/id

This file lists what changed in each release, what was retired, and what a
site should change. The current way to do things is in [README.md](README.md).

Only releases from the last week are listed. Pin the version you install
(`@engine9/id@1.21.0`); a copy of `id.iife.js` you saved earlier is the
version it was saved from.

## 1.21.0: Switch email asks before it changes who you are

The address on the site and the Delegate account in Delegate's window can
differ. The Login button now says which is which, and stops before a switch
that would lose access.

- **Switch email** to an address on another Delegate account asks first, on
  a site with core's cookie session: **Add it and keep my access**, **Switch
  anyway**, or **Stay signed in as …**. Within one Delegate account it
  switches at once, as before.
- While Delegate's window is open, the dialog says who the person still is
  on the site.
- The text under **Switch email** and **Add a sign-in address** says how
  they differ.
- New widget labels: `switchTitle`, `switchWarning`, `keepAccess`,
  `switchAnyway`, `staySignedIn`.

| Your site | What to change |
| --- | --- |
| Uses the Login button | Nothing beyond the version |
| Sets `labels` in another language | Add the five new labels |

## 1.20.0: Use a different account, when an address belongs to another one

When core refuses a sign-in with `login_reassigned` (the address was first
used on the site with another Delegate account), the Login button now says
that account may be the person's own and offers **Use a different account**
first. It opens Delegate's account picker, not the share screen. **Sign in
with a different address** is still there as the second choice.

- `reason` on `requestIdentity` and `changeDelegateInfo` also takes
  `'different_account'`. A Delegate that does not know it shows the share
  screen.
- New widget label `differentAccount`. The default `loginReassigned` text
  changed.

| Your site | What to change |
| --- | --- |
| Uses the Login button | Nothing beyond the version |
| Sets `labels.loginReassigned` | Mention the new button, or remove your text to use the default |
| Sets other `labels` in another language | Add `differentAccount` |

## 1.19.0: choose how old a Delegate sign-in your site accepts

Delegate now keeps a sign-in for up to 30 days instead of about an hour,
and each request says how old a sign-in it accepts (`max_age`). Within
that window a returning visitor gets a token without going back to
Google; older sign-ins go to Google first.

- New option `maxAge` (seconds) on `createEngine9Id` and on
  `requestIdentity`, `signIn`, `ensureLevel`, and `changeDelegateInfo`.
  Delegate defaults to 28800 (8 hours) and clamps it to 300 seconds–30
  days. Level 3 holds within the same window; Level 4 still needs its
  second factor within the last hour.
- Visitors can now **Sign out everywhere** from their Delegate page.
  Tokens your site already holds keep working until they expire.

| Your site | What to change |
| --- | --- |
| Is fine with an 8-hour window | Nothing |
| Wants a fresh sign-in more often (a bank, a clinic) | `createEngine9Id({ maxAge: 900 })`, or per request |
| Wants returning visitors to stay signed in longer (a campaign, a nonprofit) | `createEngine9Id({ maxAge: 2592000 })` |

## 1.18.0: connect a page to an engine9 MCP server

New entry `@engine9/id/mcp`, also on `window.engine9Id`:

- `connectMcp({ servers })` signs a person in to one or more engine9 MCP
  servers (OAuth authorization code + PKCE against the server, which sends
  them through Delegate and a consent screen naming your site), lists the
  accounts they may open, and calls MCP tools as them.
- `mcpButton({ mcp })` is one **Connect to engine9** button: server, sign in,
  account (shown like the login widget's role), sign out.

Nothing to register and no server code. Guide and wire protocol:
[docs/mcp.md](docs/mcp.md). Needs an engine9 server with third-party sign-in
(any https origin, consent screen, bearer-only CORS).

Nothing changes for sites that do not import it.

## 1.17.0: the Login button shows why a site refused a sign-in

For sites on `@engine9/core` 1.22.0, which decides who a sign-in is from its
list of logins. Nothing changes for a site that does not use core.

### Level 2 or more with core

Core 1.22.0 signs nobody in below Identity Level 2. A client with `core`
set now asks Delegate for at least Level 2 in every request
(`requestIdentity`, `signIn`, `ensureLevel`, `data-e9-login`), so a lower
`minLevel` no longer ends in a refused sign-in. New export:
`CORE_MIN_LEVEL`. Without `core`, levels are unchanged.

### The stop dialog

When `onLogin` throws one of the new `LOGIN_STOPS`, the Login button stays
signed out and opens its dialog with the reason and the choices:

| `code` | The dialog says | Choices |
| --- | --- | --- |
| `login_reassigned` | This address signs in here through a different Delegate account. Ask the site's administrator | **Sign in with a different address** (Delegate's share screen, with an emailed code) |
| `login_locked` | This sign-in is turned off. Ask the site's administrator | Sign in with a different address |
| `sign_in_off` | This site does not have sign-in yet. If you run it, add the login plugin (`npx e9core upgrade --plugin @engine9/schemas/login`) | None: the site's database has no `@engine9/schemas/login` |

The labels are `loginReassigned`, `loginLocked`, `signInOff`, and
`differentAddress`.
These choices belong to the Login button only: a site adds no link or page
of its own for them.

### Add a sign-in address

With core's cookie session, the signed-in dialog has **Add a sign-in
address** (a second Delegate account, then `core.addAddress()`), and then
**Stop signing in with** the old address (`core.retireAddress()`). Labels:
`addAddress`, `stopUsing`.

### API

| Added | |
| --- | --- |
| `LOGIN_STOPS`, `isLoginStop(error)` | Exported (also on `window.engine9Id`). A stop is a `DelegateIdentityError` whose `code` is the reason; `details` has `status` and `reason` |
| `core.addAddress()`, `core.retireAddress(email)` | `POST /auth/add-address` and `POST /auth/retire-address` |
| `core.session` | `'cookie'` or `'token'` |

| What a site changes | |
| --- | --- |
| A site using core's `/api/auth/login.js` | Nothing: it loads `@engine9/id@1` |
| A site that pins `@engine9/id` | `1.17.0`, with `@engine9/core` 1.22.0 |
| An `onLogin` of your own that catches core's errors | Let `isLoginStop` errors through, so the dialog can show them |

## 1.16.0: Microsoft sign-in, and email codes instead of links

### `loginProviders: ['microsoft']`

`LoginProvider` now includes `'microsoft'`: work and school accounts
(Microsoft Entra ID) and personal Microsoft accounts. Ask for it like
Facebook: `loginProviders: ['google', 'microsoft']`. Delegate shows the
button only once its operator has enabled Microsoft.

- A Microsoft sign-in counts as Level 3. Its email is **not** marked
  verified (an Entra tenant admin can set any address), and it never joins
  an existing User by email.
- The token's `auth.provider` is `microsoft.com`. If your server checks it,
  accept it too.
- TypeScript code with an exhaustive `switch` over `LoginProvider` needs a
  `'microsoft'` case.

### `loginLevel: 2` emails a code

Delegate's Level 2 screen now emails a 6-digit code that the visitor types
into the same page, instead of a sign-in link. The email has no links, so
mail filters (Microsoft Defender in particular) are far less likely to hold
it. Nothing changes in this package, and the sign-in is still Level 2.

- A Domain that wants the link sends `login_email=link` on the wire
  ([protocol](docs/protocol.md#email-codes-and-links-login_email)). This
  package has no option for it yet.
- When a code cannot be used, Delegate says why (expired, used, asked for
  in another browser, cookies blocked, and so on) and offers a link
  instead. When the browser is not keeping Delegate's cookie, it sends a
  link from the start.

| Where | Find | Change to |
| --- | --- | --- |
| `package.json` | `"@engine9/id": "1.15.0"` | `"1.16.0"` |
| A server that checks `auth.provider` | `google.com`, `facebook.com` | Also accept `microsoft.com`, if you ask for Microsoft |
| Help text for Level 2 sign-in | "We'll email you a link" | "We'll email you a code" |

## 1.15.0: `core.session: 'cookie'` (recommended with a server), and `reason: 'access_denied'`

### `core.session: 'cookie'`

**On a site with a server, `core: { apiUrl, publicApiKey, session: 'cookie' }`
is now the recommended setup.** It needs `@engine9/core` 1.18.0. Core sets
its HttpOnly `e9_session` cookie from the widget's sign-in, the same session
its redirect sign-in sets, so the server gate (`requireRole`) sees the
person however they signed in, and the site writes no route of its own that
takes the token. Before, `id.core.login()` could only return the session
token to page script, which a server cannot see.

With `session: 'cookie'`:

- Every `requestIdentity()` (and so the widget, `signIn`, and
  `changeDelegateInfo`) first calls core's `POST /auth/begin` and uses the
  `state` and `nonce` core returns. The Identity Token is then bound to a
  sign-in this browser began with core, and core refuses any other.
- A popup opens empty inside the click and goes to Delegate once core
  answers, so the round trip does not trip popup blockers.
- `id.core.login()` sends `{ delegate_token, state, cookie: true }`. The
  result has `session` and no `token`; nothing is stored in the browser.
- `id.logout()` also ends core's session (`POST /auth/logout`). It starts
  in the click, so Delegate's logout popup still opens.
- The client warns in the console when `apiUrl` is not on the page's host,
  where the browser would not send the cookie.

Also new:

- `id.core.begin()` and `id.core.logout()`.
- `loginWidget({ onLoggedOut })` runs after every logout request has
  finished. Navigate there; navigating in `onLogout` cancels them.
- `CoreLoginResult.token` is optional: it is absent with
  `session: 'cookie'`. TypeScript code that reads `result.token` as a
  `string` needs a check. `session: 'token'` (the default) still returns it.

[With a server session](README.md#with-a-server-session) and
[docs/with-core.md](docs/with-core.md) show the setup;
[`demo-festival`](../demo-festival) is the reference implementation.

### `reason: 'access_denied'`

A Site that signs a visitor in but will not let them in can now tell
Delegate why it is sending them back. Delegate opens its share screen with a
notice, in its own words, that the Site did not let them in with the address
they shared. The visitor picks another address, adds one, or uses a
different account.

- `id.changeDelegateInfo({ reason: 'access_denied' })`, and `reason` on
  `requestIdentity`. Type `ReturnReason`.
- `<button data-e9-change-delegate data-e9-reason="access_denied">`.
- `authorizeUrl` / `bridgeUrl` send `reason`.

Delegate also stops a silent loop by itself: after two silent tokens for a
Domain in two minutes, the next request shows the share screen
([protocol](docs/protocol.md#silent-loops)). No change is needed for that.

| Where | Find | Change to |
| --- | --- | --- |
| `package.json` | `"@engine9/id": "1.14.0"` | `"1.15.0"`, with `"@engine9/core": "1.18.0"` |
| `createEngine9Id` / `mount` / `loginWidget` on a site with a server | `core: { apiUrl, publicApiKey }` | `core: { apiUrl, publicApiKey, session: 'cookie' }` |
| The widget's `onLogin` on such a site | `fetch('/your/route', { body: JSON.stringify({ delegate_token: token }) })` | `await id.core.login()` (and delete the route) |
| The widget's `onLogout` | `fetch('/auth/logout'); location.assign('/')` | Nothing; `onLoggedOut() { location.assign('/') }` |
| An access-denied message | `<button data-e9-change-delegate>` | `<button data-e9-change-delegate data-e9-reason="access_denied">` |
| An access-denied handler in JavaScript | `id.changeDelegateInfo()` | `id.changeDelegateInfo({ reason: 'access_denied' })` |

## 1.14.0: A refused site key is `site_key_rejected`

When `@engine9/core` refuses the Site's public API key, `core.login()`,
`core.me()`, and `core.changeRole()` used to throw a generic error
(`invalid_request`, `login_required`, `access_denied`). That looks like a
visitor problem. A Site that caught it showed nothing, and login appeared to
work while core never created a session.

Now:

- A refused key throws `DelegateIdentityError` with code `site_key_rejected`
  (`SITE_KEY_REJECTED`, `isSiteKeyRejected(err)`). `err.details` has
  `status`, `reason` (`unknown_key`, `inactive_key`, `expired_key`,
  `missing_key`), and core's `hint`. It works with every core version: core
  1.17.0 marks the 401 `kind: 'api_key'`, and the bare
  `unauthorized: <reason>` text from earlier core is recognized too.
- The client logs it once with `console.error('[engine9/id]', …)`, even when
  the Site catches the error.
- `loginWidget()` tells the visitor it is a problem with the Site's setup and
  that logging in again will not help.
- Other core failures keep their codes. Their message is now core's `error`
  text, and `details` carries `status` and `reason`.

| Where | Find | Change to |
| --- | --- | --- |
| `package.json` | `"@engine9/id": "1.13.2"` | `"1.14.0"` |
| Script tag or CDN pin | `@engine9/id@1.13.2/dist/id.iife.js` | `@engine9/id@1.14.0/dist/id.iife.js` |
| `onCoreError`, or a `catch` around `id.core.*` | `() => {}` | Show the error when `isSiteKeyRejected(err)` (`engine9Id.isSiteKeyRejected` with the script tag) |
| Code that checks `err.code === 'invalid_request'` after `core.login()` to mean "bad key" | — | `isSiteKeyRejected(err)` |
| Code that matched the fixed messages `core /auth/me failed` or `core changeRole failed` | — | Match `err.code` instead. The message is now core's |

The fix for a refused key is on the Site: see
[When the API answers `unauthorized`](https://github.com/engine9-ai/core/blob/main/docs/deploy.md#when-the-api-answers-unauthorized).

## 1.13.2: The built files use delegate.network

1.13.0 and 1.13.1 were published with `dist/` built before the host change.
Their `dist/index.js`, `dist/content.js`, `dist/widget.js`, and
`dist/id.iife.js` still default to `https://delegate.engine9.ai`, although
the source and these notes say `https://delegate.network`. 1.13.2 is the same
source, built correctly. Publishing now rebuilds `dist/` and refuses to
publish one whose default host differs from the source.

| Where | Find | Change to |
| --- | --- | --- |
| `package.json` | `"@engine9/id": "1.13.0"` or `"1.13.1"` | `"1.13.2"` |
| Script tag or CDN pin | `@engine9/id@1.13.0/dist/id.iife.js` or `@1.13.1/` | `@engine9/id@1.13.2/dist/id.iife.js` |
| A saved copy of `id.iife.js` or `dist/` from 1.13.0 or 1.13.1 | It defaults to the old host | Replace it with the 1.13.2 file |
| Anything above, if you cannot upgrade before 2026-10-30 | No `delegateUrl` | `delegateUrl: 'https://delegate.network'` |

A site that already passes `delegateUrl: 'https://delegate.network'` works on
1.13.0 and 1.13.1 and needs no change.

## 1.13.1: Retirement date

Documentation only; no code change. 1.13.0 said `delegate.engine9.ai` would
stop working "no later than 2026-10-23". That date was wrong. The old host is
retired on **2026-10-30**. Everything in 1.13.0 below still applies.

## 1.13.0: Delegate moves to delegate.network

<!-- REMOVE-AFTER 2026-11-06: the retirement notice and the migration table below.
     One week after delegate.engine9.ai is retired (2026-10-30), delete everything from here
     to the matching "END REMOVE-AFTER" comment, and keep the "What changed" list. -->

> **`https://delegate.engine9.ai` is being retired. It will stop working on
> 2026-10-30. Move every site to `https://delegate.network` now.**

### What to change in your site

A site that does not set `delegateUrl` gets the new host by upgrading to
1.13.2 (1.13.0 and 1.13.1 shipped built files with the old default; see
1.13.2). A site that names the old host anywhere must change that text. Find
every place:

```bash
rg -n "delegate\.engine9\.ai" . -g '!node_modules' -g '!dist'
```

| Where | Find | Change to |
| --- | --- | --- |
| `createEngine9Id({ ... })` | `delegateUrl: 'https://delegate.engine9.ai'` | Delete the line (the default is `https://delegate.network`), or `delegateUrl: 'https://delegate.network'` |
| `loginWidget({ ... })`, `mount({ ... })` | `delegateUrl: 'https://delegate.engine9.ai'` | Same |
| `createDelegateProvider({ delegateUrl })`, `requestIdentity`, `bridgeUrl`, `authorizeUrl`, `logoutUrl` | `delegateUrl` naming the old host | Same |
| `window.engine9Id` (script tag) | `engine9Id.createEngine9Id({ delegateUrl: 'https://delegate.engine9.ai' })` | Same |
| Script tag or CDN pin | `https://unpkg.com/@engine9/id@1.12.1/dist/id.iife.js` (any version below 1.13.0) | `https://unpkg.com/@engine9/id@1.13.2/dist/id.iife.js` |
| A saved copy of `id.iife.js` or `dist/` in your repo (a vendored file) | A copy older than 1.13.2 hard-codes the old host as its default | Replace it with the 1.13.2 file. If you cannot yet, pass `delegateUrl: 'https://delegate.network'` |
| Your own `postMessage` origin check | `event.origin === 'https://delegate.engine9.ai'` | `'https://delegate.network'` |
| Hard-coded links and fetches | `https://delegate.engine9.ai/identity/authorize`, `/identity/bridge`, `/identity/logout`, `/identity/logout/bridge`, `/user`, `/.well-known/jwks.json`, `/.well-known/delegate-configuration` | Same paths on `https://delegate.network` |
| A server (any language) that verifies the token your browser sends it | `iss` expected to be `https://delegate.engine9.ai`, JWKS from that host | `iss` `https://delegate.network`, JWKS `https://delegate.network/.well-known/jwks.json`. With `@engine9/core`, see its [CHANGELOG](https://github.com/engine9-ai/core/blob/main/CHANGELOG.md) |
| Content-Security-Policy (`frame-src`, `connect-src`, `form-action`, `script-src`), firewall and proxy allowlists | `delegate.engine9.ai` | `delegate.network` (add it before you remove the old entry) |
| Tests and fixtures that sign tokens | `iss: 'https://delegate.engine9.ai'` | `iss: 'https://delegate.network'` |

Rules:

- **Change the browser and the server in one deploy.** The browser checks the
  token's `iss` against `delegateUrl`, and a server that verifies the same token
  checks it against its own setting. Different hosts reject each other's tokens.
- **Do not accept both issuers.** `@engine9/id` verifies `iss` against the one
  `delegateUrl` you configure. There is no "either issuer" option, and none was
  added.
- **Registered Domains need nothing.** A Domain registered with Delegate works
  on the new host. Do not ask for a new registration.

What your visitors see: each signs in once more, because the new host does not
have their Delegate session and the token saved in the browser
(`delegate_token`) names the old issuer and is dropped. Delegate recognizes the
same account, so it is the same User and the same Domain UNID.

<!-- END REMOVE-AFTER 2026-11-06 -->

### What changed

- The default Delegate URL is `https://delegate.network` (was
  `https://delegate.engine9.ai`).
- Docs, examples, and tests use the new host.

## Site steps for the last week's releases

### 1.12.1 (2026-10-23): "Logging in…" state

| Where | Change |
| --- | --- |
| `loginWidget({ labels })` | Add `loggingIn` to a custom `labels` object, or the button shows the English default while a login is in flight |
| Your `onLogin` handler | Keep it to the login: verify, find or create the person, set the cookie, and return `{ email, role, level }`. Load profile and history after the button updates |
| Server login code | Do not install or migrate during the login request. Install at deploy time and check "already set up?" with one query ([core docs](https://github.com/engine9-ai/core/blob/main/docs/identityProviders/delegate.md#keep-the-return-from-delegate-fast)) |

### 1.12.0 (2026-10-23): Login is a full-page trip

| Where | Change |
| --- | --- |
| `loginWidget({ ... })` | `mode` now defaults to `'redirect'`: signed out, **Login** sends the page to Delegate and back. To keep the old dialog and Delegate window, pass `mode: 'popup'` |
| Page load | Call `mount()` or `finishSignIn()` on every page, in browser code. A redirect return reaches the page from Delegate, and nothing finishes it unless one of them runs |
| A plain button | Replace hand-written `requestIdentity({ mode: 'redirect' })` plus `handleCallback()` with `await id.signIn({ fields: ['email'] })` on click and `await id.finishSignIn({ onSignedIn })` on load |
| `brand: { google: 'skip' }` | Delete it. It is accepted and does nothing extra; one provider on a full-page login opens by itself |
| A popup login | A browser blocks a window opened without a click, and Delegate shows its provider screen. Use a full-page login |
| First-time visitors | They now see Delegate's share screen, where they pick which email and fields to send. Do not rely on skipping it |
| New, optional | `loginProviders: ['google', 'facebook']`, `loginHint: 'ada@example.com'`, `warn: true` and `debug: true` (console reasons why Delegate shows a screen) |

### 1.11.0 (2026-10-16): short-lived tokens in a return URL

| Where | Change |
| --- | --- |
| A server callback that receives `?delegate_token=` (`response_mode=query`) | The token now lives 5 minutes by default (it was 8 hours). Exchange it at once. If you need longer, ask with `expiresIn` |
| That same callback | Keep `state` and `nonce` in a short-lived `HttpOnly` cookie and accept nothing whose `state` does not match. With `@engine9/core` use `beginLogin()` and `finishLogin()` |
| Server logs | Do not log the full callback query string; it carries the token |

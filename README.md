# `@engine9/id`

Add the Delegate **Login** button and Level-based content gates to any
website with one script tag. No server code, no database, no framework
required.

`@engine9/id` is the browser client for engine9 identity. Visitors log in
through [delegate](https://delegate.network), choose which **fields** to
share with your website, and come back with a signed **Identity Token**. The
library verifies that token in the browser and then shows or hides parts of
your page based on the visitor's **Identity Level** (0–4).

The **[login widget](#the-login-widget)** is the main way visitors interact
with Delegate. It is one button that shows who is logged in (email and role)
or **Login**, and one dialog on your page for every Delegate step: log in
with Google, switch email, change role, and log out. Start there. The
lower-level pieces (`data-e9-login` buttons, `requestIdentity()`) are for
pages that need their own controls.

This works like the soft paywall on a news site: the article is in the page,
JavaScript hides it until the visitor logs in. It is **not** a security
boundary (see [What a browser-only login can and cannot do](#what-a-browser-only-login-can-and-cannot-do)).

Zero runtime dependencies. WebCrypto only. [MIT licensed](./LICENSE).

Release notes (what changed, what was retired, and what a site changes at each
release): [CHANGELOG.md](CHANGELOG.md).

## Quick start (about ten minutes)

### 1. Register your website with delegate

Delegate only sends identity to websites it knows. Your website is identified
by its **Domain**: the host name, plus the port when it is not the default.

| Website URL                      | Domain to register    |
| -------------------------------- | --------------------- |
| `https://www.example.com/news`   | `www.example.com`     |
| `https://example.com`            | `example.com`         |
| `http://localhost:8080/`         | `localhost:8080`      |

Send the Domain to whoever runs your delegate (for the public delegate,
contact Engine9). There is no client id and no secret to keep. `www` and
non-`www` are different Domains; register each you use.

Already allowed on the public delegate for local development:
`localhost:3000`, `localhost:3001`, `localhost:3002`, `localhost:3003`.

### 2. Add the script and the Login button

**Script tag** (any HTML page):

```html
<span data-e9-login-widget></span>

<script src="https://unpkg.com/@engine9/id@1/dist/id.iife.js"></script>
<script>
  const id = engine9Id.mount();
  engine9Id.loginWidget({ id });
</script>
```

**npm** (Vite, Astro, Next, React, and so on):

```bash
npm install @engine9/id
```

```js
import { mount } from '@engine9/id';
import { loginWidget } from '@engine9/id/widget';

const id = mount();
loginWidget({ id }); // goes in [data-e9-login-widget]
```

Put the script on every page, usually with the Login button in the header.
`mount()` creates the client, finishes a login that is returning to this
page, and starts watching the `data-e9-*` attributes below. `loginWidget()`
puts the Login button in the `data-e9-login-widget` element. Run both in
browser code only (not during server rendering).

### 3. Gate some content

```html
<header>
  <span data-e9-login-widget></span>
  <span data-e9-min-level="1" hidden>
    Hello, <span data-e9-field="given_name">reader</span>
  </span>
</header>

<article>
  <h1>City council approves new transit plan</h1>
  <p>The council voted 7–2 on Tuesday to fund the first phase…</p>

  <!-- Shown to anonymous visitors (Level 0) -->
  <div data-e9-max-level="0" class="paywall">
    <p>Log in to keep reading. It's free.</p>
    <button data-e9-login>Log in</button>
  </div>

  <!-- Shown once the visitor has shared fields (Level 1 or higher) -->
  <div data-e9-min-level="1" hidden>
    <p>The plan adds three bus rapid transit lines by 2029…</p>
    <p>…rest of the article…</p>
  </div>
</article>
```

The paywall's `data-e9-login` button starts the same login as the widget,
right where the reader is stuck.

That is the whole integration. Serve the page over `http://` or `https://`
(not `file://`), open it, and click **Login**.

### What the visitor sees

1. **Login** opens the Delegate dialog on your page. It says what your site
   asks for (for example "your name and email address").
2. **Log in with Google** opens a Delegate window. First-time visitors sign
   in with Google. (Your site can also offer an emailed sign-in link; see
   [Sign-in screens](#sign-in-screens-google-only-or-google-plus-an-email-link).)
   Returning visitors are already signed in.
3. Delegate asks which fields (name, email) to share with your Domain.
   Required fields are part of logging in; optional fields are checkboxes.
   Delegate remembers that choice as a **Grant**, so the next login on your
   Domain is instant.
4. The window closes. The button now shows the visitor's email (and role, if
   your site has roles), and gated content appears.

Clicking the button again opens the same dialog to **switch email**,
**change role**, or **log out**. Nothing navigates away from your page.

The login lasts until the Identity Token expires (about eight hours) and carries
across tabs. Logging in again renews it without another chooser because the
Grant is remembered.

## The simple button

The shortest sign-in for a new visitor is your page, then Google, then back.
Use a full-page login that skips Delegate's own Google button, and say on your
button what it shares:

```html
<button id="login">Continue with Google (shares your email with this site)</button>
```

```js
import { createEngine9Id } from '@engine9/id';

const id = createEngine9Id({
  brand: { name: 'My Site', color: '#7a1fa2' },
  core: { apiUrl: '/api', publicApiKey: 'e9publickey_…' }, // optional
});

// On every page load: finish a login that came back, log in to core, run your code.
await id.finishSignIn({ onSignedIn: ({ identity, session }) => showAccount(identity, session) });

// On click: Delegate sends the visitor to Google, then back to this page.
document.getElementById('login').addEventListener('click', () =>
  id.signIn({ fields: ['email'] }),
);
```

`signIn()` is `requestIdentity({ mode: 'redirect' })` and returns at once,
without redirecting, when the visitor is already signed in at that Level.
Delegate opens a single provider by itself, then shows its share screen on
a first visit so the visitor can pick which email and fields to send.
`finishSignIn()` is `handleCallback()`, then `core.login()` when `core` is
set, then your `onSignedIn`. It resolves `null` when no login came back;
`onCoreError` keeps the visitor signed in when core refuses. If you catch
that error, show it: a `site_key_rejected` error (`isSiteKeyRejected(err)`)
means core refused the site's public key, which no visitor can fix.

Or let the widget be the button: `loginWidget({ id, fields: ['email'] })`
makes **Login** a single button (redirect is the default). The dialog opens
once the visitor is signed in, including after a redirect return if they
still need to pick a role.

The Provider Selector stays on screen when there is more than one provider,
`loginLevel: 2` (the email-link field), or a popup (a browser blocks a
window opened without a click). `loginHint: 'alex@example.com'` hands a
known address to Google so it can skip its account chooser.

When Delegate will show its provider screen, the client logs why on the
console (`[engine9-id] Delegate will show its provider screen because this
is a popup…`), on `localhost` automatically and elsewhere with `warn: true`
or `debug: true`. Every reason a Delegate screen can still appear is in
[docs/protocol.md](./docs/protocol.md#when-a-delegate-screen-appears).

Server-side sites using `@engine9/core` can skip the JavaScript: its
`/api/auth/start` link does the same thing with one `<a href>`.

## The login widget

The login widget is the main way visitors interact with Delegate: one button
and one dialog for everything. The button shows the logged-in email and
role, or **Login**. Clicking it opens a dialog on your page that:

1. **Logs in** (a full-page trip to Delegate by default; `mode: 'popup'`
   keeps the dialog and opens a Delegate window. With `loginLevel: 2`,
   Google or an emailed link).
2. **Switches email**: the address your site receives (Delegate's share
   screen, `prompt=select`, in a popup). The visitor can also add an
   address or use a different account there.
3. **Changes role** on your site, when you give it roles.
4. **Logs out**, on your site only or on Delegate too (a small popup, no
   redirect).
5. Shows **Delegate branding**, unless you turn it off.

The dialog stays open behind Delegate's popups and updates when they answer.
Use it in your header on every page instead of separate Log in, Change your
Delegate information, and Log out buttons.

### Why each part is there

Every site that rebuilds sign-in as its own "Log in" link or window loses one
of these, and the visitor gets stuck in a way the site cannot see. Use the
widget; change its labels and colours, not its parts.

| Part | Why it is needed | What breaks without it |
| --- | --- | --- |
| **The email on the button** | People sign in to Delegate with more than one address (work, personal, a client's). They need to see which one this site got before they act on it. | Someone posts, buys or reports as the wrong address and only finds out later, or never. |
| **Switch email** (Delegate's share screen, `prompt=select`) | Delegate returns the address it remembers without asking, so a plain "Log in" always comes back as the same one. Switch email is the only way to choose another, or add one. | A visitor signed in as the wrong address cannot become the right one. Logging out of your site does not help: the next Log in returns the same address. |
| **Log out, with the Delegate choice** (`logoutDelegate: 'ask'`) | Ending only your site's session leaves Delegate signed in, which is right on the visitor's own computer and wrong on a shared one. Only the visitor knows which. | On a shared computer the next person is signed in as the last one. |
| **Level and fields** (`minLevel`, `fields`) on every login and switch | A switch is a new login: it has to meet the same Level and share the same fields, or the site receives an address it cannot use. | A switch "succeeds" with an unverified address the server then refuses, with no way back. |
| **The `state` checks** (and `state_mismatch` treated as "sign in again") | A return from Delegate must answer a request this browser made. | A stale tab or a link opened in another browser shows an error, or worse, signs in the wrong request. |
| **`onLogin` hands the result to your server** (`id.core.login()`) | The server decides who someone is and what they may do; the page only shows it. | Pages that trust what the browser says. |

The quick start above is the whole setup. Everything is configurable from
the call:

```js
import { mount } from '@engine9/id';
import { loginWidget } from '@engine9/id/widget';

const id = mount();
const widget = loginWidget({
  id,
  target: '#login',                     // default: [data-e9-login-widget], else <body>
  minLevel: 1,                          // Level a login asks for
  fields: ['given_name', 'email'],      // required fields (default: Delegate's)
  optionalFields: ['phone'],
  loginLevel: 2,                        // also offer an emailed sign-in link
  branding: false,                      // hide the Delegate mark and footer
  siteName: 'The Daily Example',
  labels: { login: 'Sign in' },
  roles: [
    { id: 'reader', name: 'Reader' },
    { id: 'editor', name: 'Editor', description: 'Publish stories', requiredAuth: { minLevel: 3 } },
  ],
  role: localStorage.getItem('role'),
  onRoleChange: (roleId) => localStorage.setItem('role', roleId),
});
```

Roles are yours. The widget lists them, locks the ones the visitor's Level
does not meet ("Needs Level 3"), and calls `onRoleChange`. Throw from it to
refuse; the message appears in the dialog. Without `roles` there is no Role
section. Page-local roles like these are
[declared roles](./docs/declared-roles.md); for enforced roles, see
[With a server session](#with-a-server-session).

| Option | Default | Meaning |
| --- | --- | --- |
| `id` | a new client (`local` storage) | The client from `mount()` or `createEngine9Id()` |
| `target` | `[data-e9-login-widget]`, else `<body>` | Element or selector for the button |
| `minLevel`, `maxLevel`, `fields`, `optionalFields`, `loginLevel` | Level 1, Delegate's fields | What every login and email switch asks Delegate for |
| `mode` | `'redirect'` | Signed-out Login is a full-page trip to Delegate. `mode: 'popup'` opens the dialog first. See [The simple button](#the-simple-button) |
| `branding` | `true` | Delegate mark in the dialog and "Sign-in by Delegate" footer |
| `siteName` | `location.hostname` | Name in the dialog title |
| `labels` | English | Any button or title text (`login`, `loggingIn`, …). `{site}` in `title` / `signedInTitle` is replaced |
| `theme` | `'auto'` | `'light'` or `'dark'`; `auto` follows the system |
| `roles`, `role`, `onRoleChange` | none | Role section |
| `user` | from the Identity Token | Your server session's `{ email, role, level }`. Set it when your session outlives the token |
| `onLogin(identity, token)` | none | After login or an email switch. Send `token` to your server; return the new `user` |
| `onLogout()` | none | End your server session |
| `logoutDelegate` | `false` | `false` logs out of this site only; `'ask'` adds a checkbox to also end the Delegate session; `true` always ends it |
| `onError` | `console.warn` | Every error the dialog shows |

While a login is in flight the button reads **Logging in…** with a spinner
(`labels.loggingIn`; `data-state="logging-in"`, `aria-busy="true"` on the
button). That covers the click, and the return from Delegate until `onLogin`
answers: the widget sees the `delegate_token` in the URL on the first paint,
so a visitor never sees a plain Login button while your server is still
finishing the login. Keep `onLogin` fast (see
[With a server session](#with-a-server-session)): it is the part of the wait
you control.

The widget returns `{ element, id, open(), close(), update({ user?, role? }), destroy() }`.
Call `widget.open()` from your own link to show the dialog, and
`widget.update({ role })` when your page changes the role some other way.

Styling: set `--e9-accent`, `--e9-bg`, `--e9-fg`, `--e9-muted`, `--e9-border`,
`--e9-surface`, and `--e9-font` on `.e9-login-widget`. The element has
`data-state` (`signed-in` / `signed-out`) and `data-role`, and exposes
`::part(button)`, `::part(email)`, `::part(role)`, and `::part(dialog)`.

### With a server session

**On a site with a server, this is the recommended way to use the widget.**
`@engine9/core` 1.18.0 and later set their own HttpOnly `e9_session` cookie
from the widget's sign-in, so the site writes no route that takes the token.
The server, with core's `requireRole`, is the one that enforces roles; the
widget just offers them. Pass the server's view of the session as `user`.

```js
import { createEngine9Id } from '@engine9/id';
import { loginWidget } from '@engine9/id/widget';

const id = createEngine9Id({
  core: { apiUrl: '/api', publicApiKey: 'e9publickey_…', session: 'cookie' },
});
loginWidget({
  id,
  user: JSON.parse(document.body.dataset.user || 'null'),
  roles,
  async onLogin() {
    // core checks the nonce it issued for this sign-in, then sets e9_session.
    const { session } = await id.core.login();
    return { email: session.email, role: null, level: session.level };
  },
  onLoggedOut() {
    // id.logout() already ended core's session; server-rendered pages follow the cookie.
    location.assign('/');
  },
});
```

What `session: 'cookie'` does:

- Each sign-in starts with core's `POST /api/auth/begin`, which returns a
  nonce bound to this browser. The popup opens empty inside the click and
  goes to Delegate once core answers, so popup blockers allow it.
- `id.core.login()` posts `{ delegate_token, state, cookie: true }`. Core
  refuses a token for any other request, or from another site's page, sets
  `e9_session`, and returns `{ session }` with no token. Nothing in page
  script can read the session.
- `id.logout()` also calls core's `POST /api/auth/logout`. Navigate in
  `onLoggedOut`, which runs after every logout request has finished, not in
  `onLogout`, which would cancel them.
- `apiUrl` must be on the page's host, or the browser will not send the
  cookie (the client says so in the console).

The festival demo ([`demo-festival`](../demo-festival)) does exactly this,
and is the reference implementation. The full setup, including the redirect
sign-in without JavaScript and the server gate, is core's
[Sign-in on a site](../core/docs/sign-in.md).

The default, `session: 'token'`, keeps the session token in this client's
storage and sends it as `X-Engine9-Session`. Use it only on a site with no
server routes of its own.

**Keep the return from Delegate quick.** Between Delegate's last screen and
the logged-in button, your server verifies the token, finds or creates the
person, and sets the session cookie. The widget shows **Logging in…** the
whole time, but a cold server can still make it feel long:

- Do not install or migrate during a login. Asking "is this already set up?"
  is one query; installing every schema plugin is dozens. Install at deploy
  time and check on login (see
  [`demo-festival`](../demo-festival/src/lib/engine9.ts)).
- Do **only** the login in `onLogin`: `id.core.login()`, then return
  `{ email, role, level }`. Load everything else (profile,
  history, recommendations) after the button has updated.
- Return the `user` from `onLogin` so the widget does not need a second
  request to learn who logged in.

### Inside a frame on another site

Some widgets live in your site's page but are shown inside someone else's: a
feedback panel, a comments box, a support chat, served from your origin in an
`<iframe>`. Log in there works as it does everywhere: **one click on the
inline Log in with Google, a full-page sign-in, straight to Google.** Only the
page that goes to Delegate changes: it is the whole tab, not the frame.

Do not use `mode: 'popup'` for Log in from a frame. Delegate cannot go
straight to Google in a popup (Google cuts the window off from the page that
opened it), so the person gets Delegate's own Sign in button in a second
window, then Google in a third.

How the tab signs in and gets back to the frame (Folio's Report a problem
panel does exactly this: `folio-server/src/embed.js`):

1. **The frame keeps a secret.** It makes a random string, keeps it in its own
   `sessionStorage` (your origin, separate for each site, unreadable by that
   site's page), along with anything the person typed.
2. **The tab goes to your server.** The frame asks the page (`postMessage`;
   your script on the site does `location.assign`) to open
   `https://you.example/frame-signin?challenge=<SHA-256 of the secret>&return=<the page>`.
   Your server checks the return page is on a site you serve, then starts a
   redirect sign-in bound to this browser with core:
   `auth.beginLogin({ returnTo, cookieName, data: { challenge, back } })`.
   Delegate goes straight to Google and back.
3. **Your server hands back a one-time code.** On the return,
   `auth.finishLogin(token, { state, cookie, cookieName })` gives you core's
   session token. Keep it for a minute or two under a random code (store only
   the code's hash), and redirect to `back#signin=<code>`. Use
   `auth.readLoginRequest` to send a cancelled sign-in back with a reason.
4. **Only the frame can claim it.** Your script on the page takes the code out
   of the address and opens the frame with it. The frame posts code and secret
   to your server, which checks `SHA-256(secret)` against the challenge, the
   `Origin` header, and the expiry, deletes the code, and answers with the
   session token. The site's page saw the code but not the secret.
5. **The frame keeps the session as a token.** Inside another site your cookie
   is a third-party cookie: browsers do not keep or send it. Use
   `session: 'token'` with `storage: 'session'`, and put the claimed token
   where the client keeps it (`sessionStorage`, key `engine9_core_session`).

Signed in, show the Login widget for who is signed in, Switch email and Log
out. Switch email opens Delegate's address chooser in a window, which is fine:
that screen is Delegate's own and needs no provider.

```js
const id = createEngine9Id({
  storage: 'session',
  core: { apiUrl: '/api', publicApiKey: 'e9publickey_…', session: 'token' },
});
loginWidget({
  id,
  target: '#who',            // hidden until signed in; your Log in with Google starts step 2
  mode: 'popup',             // used only by Switch email inside a frame
  minLevel: 3,
  fields: ['email'],
  logoutDelegate: 'ask',
  async onLogin() {
    const { session } = await id.core.login();
    return { email: session.email, role: null, level: session.level };
  },
});
// Your own routes get the session from the widget's client:
await id.core.fetch(`${location.origin}/your/route`, { method: 'POST', body: JSON.stringify(data) });
```

- **Your server checks the `X-Engine9-Session` header** as it checks the
  cookie: verify it with core (`auth.verifySession(token)`), apply the same
  Level and access rules, and answer 401 when it is missing or expired so the
  frame shows Log in again. Accept it only on the routes the frame calls, and
  only from your own origin (`Origin` header).
- **Do not** drop the widget once signed in, or replace it with an email line
  of your own. That is how the frame loses Switch email, and a visitor signed
  in to Delegate as the wrong address cannot report, comment or ask as the
  right one.

The visitor signs in once per tab in the frame, even when they are already
signed in to your site in another tab: the two are different storage, by
design of the browser.

## Content gates in HTML

Put these attributes on any element. The library toggles the element's
`hidden` attribute whenever the identity changes, and writes
`data-e9-state="allowed"` or `data-e9-state="blocked"` for CSS.

| Attribute                        | Element is shown when…                                          |
| -------------------------------- | --------------------------------------------------------------- |
| `data-e9-min-level="N"`          | the visitor's Level is `N` or higher                            |
| `data-e9-max-level="N"`          | the visitor's Level is `N` or lower (teasers, paywall prompts)  |
| `data-e9-two-factor`             | the visitor signed in with a second factor                      |
| `data-e9-login`                  | the visitor is **below** the button's Level (default 1)         |
| `data-e9-logout`                 | the visitor is signed in (Level 1 or higher)                    |
| `data-e9-change-delegate`        | the visitor is signed in (Level 1 or higher)                    |

Combine `min` and `max` for a band: `data-e9-min-level="1" data-e9-max-level="2"`.
No identity counts as Level 0.

Start gated content with the `hidden` attribute in your HTML so it does not
flash before the script runs. Start teasers visible.

Buttons and text. The [login widget](#the-login-widget) already covers log
in, switch email, and log out for the whole site; use these buttons inside
your content, where a reader needs one specific step ("Log in to keep
reading", "Confirm your email to comment"):

| Attribute                              | What it does                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `data-e9-login`                        | Click opens delegate asking for Level 1                                       |
| `data-e9-login="2"`                    | Same, asking for Level 2 (visitor must confirm an email or phone)            |
| `data-e9-fields="given_name,email"`    | Required fields the button requests. Default: `display_name`, `email`        |
| `data-e9-optional-fields="phone"`      | Optional fields. Declining one does not drop the visitor to Level 0          |
| `data-e9-prompt="select"`              | Always show the field form again                                              |
| `data-e9-login-level="2"`              | Delegate's sign-in screen also offers an emailed sign-in code (default: Google only). See [Sign-in screens](#sign-in-screens-google-only-or-google-plus-an-email-link) |
| `data-e9-login-providers="google,facebook"` | Delegate's sign-in screen also offers Facebook (default: Google only). See [Sign-in providers](#sign-in-providers-google-facebook-and-microsoft) |
| `data-e9-logout`                       | Click forgets the identity on this website                                   |
| `data-e9-logout="delegate"`            | Also signs the visitor out of delegate itself, then returns to this page     |
| `data-e9-change-delegate`              | "Change your Delegate information": reopens delegate to pick another email address or change what is shared. Value is the minimum Level (default 1) |
| `data-e9-reason`                       | On a `data-e9-change-delegate` element: `access_denied` on an access-denied message. Delegate then tells the visitor this Site did not let them in with the address they shared |
| `data-e9-field="given_name"`         | Replaces the element's text with that shared field when available            |
| `data-e9-level`                        | Replaces the text with the Level number (`0`–`4`)                            |
| `data-e9-level="name"`                 | Replaces the text with the Level name (`Provided`, `Contact Confirmed`, …)   |

Fields you can request and display: `display_name`, `given_name`,
`family_name`, `email`, `phone`. `email_verified` and `phone_verified` are
booleans on the identity; use them from JavaScript.

### Example: article with a soft paywall

```html
<article data-story>
  <p>First two paragraphs are free…</p>
  <div data-e9-max-level="0" class="fade-out">
    <button data-e9-login data-e9-fields="given_name,email">Log in to continue</button>
  </div>
  <div data-e9-min-level="1" hidden>
    <p>Full text…</p>
  </div>
</article>
```

### Example: comments need a confirmed email (Level 2)

```html
<section id="comments">
  <div data-e9-max-level="1">
    <p>Confirm your email to join the discussion.</p>
    <button data-e9-login="2">Confirm email</button>
  </div>
  <form data-e9-min-level="2" hidden>…</form>
</section>
```

Level 2 needs an email or phone delegate has confirmed (visitors do that once
on their delegate details page, or by signing in to delegate with a verified
email). Declining a required field returns `level_unavailable` to `onError`,
so keep a "why" sentence next to the button.

Signing in with Google already counts as Level 3, which is more than Level 2.
To let people without Google in too, add `data-e9-login-level="2"`. Delegate
then also offers "Email me a sign-in code":

```html
<button data-e9-login="2" data-e9-login-level="2">Confirm email</button>
```

### Example: the site does not know that address

A person can sign in with an address your site does not have on file (a
personal Gmail instead of the address on your member list). They are signed
in to delegate, so a second "Sign in with Google" does nothing new. **Switch
email** in the [login widget](#the-login-widget) is the fix: Delegate shows
the share page again with their email addresses. They can pick another one,
add one, or use a different Google account. Your page then gets a new token.

Next to the message itself, a **Change your Delegate information** button does
the same thing in one click:

```html
<div data-e9-min-level="1" hidden>
  <p>That address isn't on our list. Use the address we have for you.</p>
  <button data-e9-change-delegate data-e9-reason="access_denied">Use a different email</button>
</div>
```

From JavaScript: `id.changeDelegateInfo()`. It repeats the fields the
current Grant asked for. With `storage: 'memory'` there is no saved Grant
after a page load, so pass the same `fields` and `minLevel` you log in with.

### Example: greeting and badge

```html
<p data-e9-min-level="1" hidden>
  Welcome back, <b data-e9-field="display_name">friend</b>
  (<span data-e9-level="name"></span>).
</p>
```

## Content gates in JavaScript

Use `id.gate()` when hiding is not enough: blur, swap, load, or track.
Hooks run right away and again every time the identity changes.

```js
const id = engine9Id.mount(); // or: import { mount } from '@engine9/id'

const story = document.querySelector('[data-story]');

id.gate({
  minLevel: 1,
  onAllow(identity) {
    story.classList.remove('blurred');
    console.log('reader', identity.sub, 'level', identity.level);
  },
  onBlock() {
    story.classList.add('blurred');
  },
});
```

`gate()` accepts `minLevel`, `maxLevel`, and `twoFactor` (same rules as the
attributes) and any of these hooks:

| Hook                          | Runs when                                                        |
| ----------------------------- | ---------------------------------------------------------------- |
| `onAllow(identity)`           | the visitor meets the gate                                       |
| `onBlock(identity)`           | the visitor does not (`identity` is `null` when logged out)      |
| `onChange(allowed, identity)` | every evaluation                                                 |

It returns a function that stops the gate:

```js
const stop = id.gate({ minLevel: 2, onAllow: loadComments });
// later
stop();
```

Other things you will reach for:

```js
// Open the login widget's dialog from your own link.
document.querySelector('#account-link').onclick = () => widget.open();

// Start login directly from your own button (no dialog).
myButton.onclick = () =>
  id.requestIdentity({ minLevel: 1, mode: 'popup', fields: ['given_name', 'email'] })
    .catch((err) => console.warn(err.code)); // access_denied, login_required, …

// Read the verified identity (or null).
const identity = id.getIdentity();
identity?.level;                 // 0–4
identity?.fields?.given_name;   // only fields the visitor agreed to share
identity?.fields?.email_verified;
identity?.sub;                   // Domain UNID: stable id for this person on your Domain

// React to any change (login, logout, expiry).
id.onChange((identity) => render(identity));

// Ask for a higher Level only when the current one is too low.
await id.ensureLevel(2);

// Log out on this website only, or on delegate too (redirect, or a popup).
id.logout();
id.logout({ delegate: true });
await id.logout({ delegate: true, mode: 'popup' });

// Added new data-e9-* markup? Re-scan.
id.apply();
```

`await id.ready` resolves after a returning login has been verified, if you
need to run code after that point.

### `mount(options)`

Every option is optional.

| Option        | Default                        | Meaning                                                          |
| ------------- | ------------------------------ | ---------------------------------------------------------------- |
| `minLevel`    | `1`                            | Level a bare `data-e9-login` asks for                            |
| `fields`      | delegate default               | Required fields login buttons request                            |
| `mode`        | `'popup'`                      | `'redirect'` sends the whole page to delegate and back           |
| `prompt`      | —                              | `'select'` always shows the chooser                              |
| `loginLevel`  | `3` (Google only)              | `2` also offers an emailed sign-in code. See [Sign-in screens](#sign-in-screens-google-only-or-google-plus-an-email-link) |
| `loginProviders` | `['google']`                | `['google', 'facebook']` also offers Facebook. See [Sign-in providers](#sign-in-providers-google-facebook-and-microsoft) |
| `brand`       | your Domain, Delegate blue     | `{ name, color, logo, wordmark, background, text, card, cardText, font, google }` on delegate's sign-in page and email. See [Branding the sign-in](#branding-the-sign-in) |
| `root`        | `document`                     | Where to look for `data-e9-*` elements                           |
| `onError`     | `console.warn`                 | Called when login fails or a redirect returns `error=`           |
| `storage`     | `'local'`                      | `'session'` forgets on tab close; `'memory'` on page unload      |
| `domain`      | from `location`                | Your Domain (`host` or `host:port`). Set it when testing behind a proxy |
| `delegateUrl` | `https://delegate.network`     | Your own delegate deployment                                     |
| `core`        | —                              | `{ apiUrl, publicApiKey }` for [`@engine9/core`](#going-further) |

The token's `iss` is checked against the one `delegateUrl` you configured.
Leave `delegateUrl` unset to use the default, `https://delegate.network`.

<!-- REMOVE-AFTER 2026-11-06: delegate.engine9.ai retirement notice. Delete this block one week after the old host is retired on 2026-10-30. -->
> **Moving to `delegate.network`.** `https://delegate.engine9.ai` is being
> retired and will stop working on 2026-10-30. If your page or
> server sets `delegateUrl` (or an issuer, a CSP entry, or a link) to the old
> host, change it to `https://delegate.network`, or delete `delegateUrl` to
> use the default. Update `id.iife.js` to 1.13.2 and change any server that
> verifies the token in the same deploy. The exact list of places is in
> [CHANGELOG.md](CHANGELOG.md#1130-delegate-moves-to-delegatenetwork).
<!-- END REMOVE-AFTER 2026-11-06 -->

Popup mode falls back to a full-page redirect when the browser blocks the
popup. Either way `mount()` picks up the token on return and cleans the URL.

## Identity Levels

A Level says how confident delegate is about who the visitor is. It is a fact
about the login, not a permission you grant.

| Level | Name                                | How a visitor gets there                                    |
| ----- | ----------------------------------- | ----------------------------------------------------------- |
| 0     | Inferred                            | Opened your page. Anonymous; no fields shared                |
| 1     | Provided                            | Shared a name or email; nothing confirmed                    |
| 2     | Contact Confirmed                   | The shared email or phone is confirmed                       |
| 3     | Trusted Provider Confirmed          | Signed in with a trusted provider (Google) recently          |
| 4     | Trusted Provider Strongly Confirmed | Level 3 plus a second factor                                 |

Levels 5–7 are reserved for real-world identity checks and are not issued
today. Names and descriptions are available from `engine9Id.describeLevel(n)`.

Pick the lowest Level that does the job. Level 1 is right for "log in to keep
reading". Level 2 is right when you will email the person. Level 3 or 4 is
right when you want a stronger sign that this is the same human each time.

## Sign-in screens: Google only, or Google plus an email link

When a visitor is not signed in to delegate yet, delegate shows one of two
sign-in screens. Your site picks which one with `loginLevel`.

| `loginLevel`        | The visitor sees                                      | Use it when                                                |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| `3` (default) or `4` | **Sign in with Google** only                         | You need Level 3 or 4, or have no reason to change it       |
| `2`                 | **Sign in with Google**, or **Email me a sign-in code** | Level 0–2 is enough and you want people without Google too |

**Codes, not links, by default.** Delegate emails a 6-digit code that the
visitor types into the same sign-in page. The email has no links, so mail
filters (Microsoft Defender in particular) are far less likely to quarantine
it, and there is no second tab or browser to get lost in. A Domain that
prefers a sign-in link sends `login_email=link` on the wire
([protocol](./docs/protocol.md#email-codes-and-links-login_email)); this
package does not have an option for it yet.

**Why Google only is the default.** An emailed code or link proves the
person can read that inbox. That is Level 2 (Contact Confirmed) and never
more. If your site asks for Level 3 or 4 and the visitor signs in by email,
delegate still cannot issue the Level you need, and the login ends in
`level_unavailable`. Showing only trusted providers avoids that dead end.

**Turn on the email link for the whole site:**

```js
const id = engine9Id.mount({ loginLevel: 2 });
// or: createEngine9Id({ loginLevel: 2 })
```

**Only for one button:**

```html
<button data-e9-login data-e9-login-level="2">Get the newsletter</button>
```

**Only for one call** (overrides the site-wide setting either way):

```js
await id.requestIdentity({ minLevel: 2, mode: 'popup', loginLevel: 2 });
await id.ensureLevel(3, { loginLevel: 3 }); // members area: Google only
```

What `loginLevel` does **not** do:

- It does not set the Level on the token. `minLevel` / `maxLevel` and how
  the visitor actually signed in decide that. A visitor on the `2` screen who
  picks Google still gets Level 3.
- It cannot lower a requirement. With `minLevel: 3` or higher, delegate
  shows Google only even when you pass `loginLevel: 2`.
- It does nothing for visitors who are already signed in to delegate. They
  skip the sign-in screen entirely.
- It is a soft browser setting, like every other option here. Your server
  (or `@engine9/core` roles) still decides what a Level is allowed to do.

On the wire this is `login_level=2` on `/identity/authorize` and
`/identity/bridge` ([protocol](./docs/protocol.md#sign-in-screen-login_level)).
Server-side sites using `@engine9/core` pass `loginLevel: 2` to
`auth.identityUrl()`.

## Sign-in providers: Google, Facebook, and Microsoft

Delegate's sign-in screen offers Google by default. Ask for Facebook or
Microsoft too:

```js
const id = createEngine9Id({ loginProviders: ['google', 'facebook'] });
```

```html
<button data-e9-login data-e9-login-providers="google,facebook">Log in</button>
```

```js
await id.requestIdentity({ minLevel: 1, loginProviders: ['google', 'facebook'] });
```

- Delegate's operator decides which providers exist. If Facebook is not
  enabled there, the screen shows Google and nothing breaks.
- A Facebook sign-in counts as Level 3, like Google. Its email is not marked
  verified, and Facebook can return no email at all, so ask for `email` as
  optional if you can live without it.
- Microsoft covers work and school accounts (Microsoft Entra ID) and
  personal Microsoft accounts. It is the easiest way in for people at
  organizations that run Microsoft 365, whose mail filters often quarantine
  emailed sign-in links. It counts as Level 3; its email is not marked
  verified either, because an organization's admin can set any address.
- The token's `auth.provider` is `google.com`, `facebook.com`, or
  `microsoft.com`. If your server checks it, accept every provider you ask
  for.
- One person is one User per email address. If a Facebook sign-in's email
  already belongs to a Google User, Delegate asks the person to continue with
  Google once; after that both buttons reach the same User. Microsoft
  cannot be added to an existing User: if a Microsoft sign-in's email
  already has one, Delegate asks the person to sign in the way they did
  before.
- One provider on a full-page login opens that provider by itself.

On the wire this is `login_providers=google,facebook`
([protocol](./docs/protocol.md#sign-in-providers-login_providers)).
Server-side sites using `@engine9/core` pass `loginProviders` to
`auth.identityUrl()`.

## Branding the sign-in

Delegate's sign-in page and sign-in email lead with your site: "Sign in to
{name}", your Domain under it, buttons in your color, your logo. Delegate
appears only in the footer and as "{name} via Delegate" on the email.

```js
const id = engine9Id.mount({
  brand: {
    name: 'The Festival',                       // up to 60 characters
    color: '#7c1d3f',                                // #rgb or #rrggbb
    logo: 'https://festival.engine9.ai/logo.svg',     // https, on your Domain
    wordmark: 'https://festival.engine9.ai/wordmark.svg', // wide logo, sign-in page only
    background: '#f6eef2',                           // the sign-in page
    text: '#120a10',                                 // readable on background
    card: '#4a1942',                                 // the card, instead of a tint of background
    cardText: '#f6eef2',                             // readable on card
    font: 'Playfair Display',                        // or system, sans, serif, rounded, mono
    google: 'brand',                                 // or 'standard', 'skip'
  },
});
```

That is all there is. Delegate keeps none of it: it rides along on each
login request, so change it whenever you like. Your Domain is always shown
next to the name, a logo or wordmark must be served from your Domain (or a
subdomain), and anything that breaks a rule is ignored. `wordmark`,
`background`, `text`, `card`, `cardText`, and `font` style the sign-in page
only; the email keeps its plain look.

| Option | Rule |
| --- | --- |
| `wordmark` | A wide logo, same rule as `logo`. Shown at the top of the card up to 240px wide and 120px tall, in place of `logo`. |
| `background` | `#rgb` or `#rrggbb`. The page, with the card tinted from it unless `card` is set. |
| `text` | `#rgb` or `#rrggbb`. Ignored when it is under 4.5:1 contrast on the background; delegate then picks white or near-black. |
| `card` | `#rgb` or `#rrggbb`. The card, so it can contrast with the page (a plum card on a light page, or the reverse). |
| `cardText` | `#rgb` or `#rrggbb`. Text on `card`. Ignored under 4.5:1 contrast; delegate then uses `text` if that reads on the card, else white or near-black. Ignored without `card`. |
| `font` | `system`, `sans`, `serif`, `rounded`, `mono`, or a Google Fonts family name (letters, digits, and spaces). Delegate loads the family from Google Fonts and falls back to the system font. |
| `google` | `standard` (Google's white button, the default), `brand` (your color, "Continue with Google"), or `skip`. |

**The second sign-in button.** After your own Log in button, delegate shows
its Google button. `google: 'brand'` makes it read as the next step:
"Continue with Google", in your color. `google: 'skip'` goes straight to
Google instead, but only on a full-page login (`mode: 'redirect'`) where
Google is the only choice. A popup login (the default, and `loginWidget()`)
still shows the button as `brand`: browsers block a window that opens
without a click.

`loginWidget({ siteName })` uses `siteName` as the name when `brand` is not
set. On the wire: `brand_name`, `brand_color`, `brand_logo`,
`brand_wordmark`, `brand_background`, `brand_text`, `brand_card`,
`brand_card_text`, `brand_font`, `brand_google`
([protocol](./docs/protocol.md#branding)).

## What a browser-only login can and cannot do

The token is verified in the browser (ES256 signature against delegate's
public keys, issuer, your Domain, expiry). That makes it safe to trust for
**what to show**. It does not make the page a vault.

Fine without a server:

- Hide and show content, greetings, badges, "continue reading" layouts.
- Personalize with the fields the visitor chose to share.
- Recognize the same visitor on return (`identity.sub`, the Domain UNID).
- Decide when to ask for a higher Level.

Not fine without a server:

- Keeping content secret. Gated HTML is still in the page source. Anyone
  can remove the `hidden` attribute in devtools or read the token from
  storage.
- Authorizing an action (publishing, paying, deleting, admin pages).
- Storing people in a database or assigning roles.

If you need those, keep this library in the browser and add
[`@engine9/core`](../core/docs/deploy.md) on your server. Core verifies the
same Identity Token, maps it to a `person_id`, and enforces roles with a real
403. See [Going further](#going-further).

## Troubleshooting

| Symptom                                                   | Fix                                                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Delegate says the domain is not allowed (`invalid_domain`) | Register the exact Domain. `www.example.com` and `example.com` are different; so is the port  |
| "Login is not available on http://… because the connection is not secure" (`insecure_domain`) | The page is plain `http://`. Login works only on `https://`, or `http://localhost` / `127.0.0.1` for development |
| Nothing happens on click                                  | The page is `file://`, or the click did not come from a user gesture. Serve over http(s)      |
| Popup opens and closes, page unchanged                    | Check the console: `onError` receives the code. `access_denied` = visitor closed the window, or the window lost its link to this page (`error.details.reason === 'popup_closed'`; a Cloudflare bot check on Delegate causes this); `level_unavailable` = they chose "Stay anonymous" or declined a required field |
| You need to see each login step                           | `createEngine9Id({ debug: true })` logs every step to the console with the prefix `[engine9-id]` |
| Content flashes before hiding                             | Add `hidden` to gated elements in the HTML                                                    |
| Visitor is logged out after an hour                       | Tokens expire. **Login** → **Log in with Google** renews silently; or call `id.ensureLevel(1)` on a gesture |
| Visitor came back from Delegate and is still logged out, with no error | The return answered a request this browser does not have (`state_mismatch`): another tab, an older popup, or an email link opened in a different browser. `mount()` and the widget ignore it on purpose. **Login** again; it is silent when they are signed in to Delegate. See [A login that answers another request](#a-login-that-answers-another-request) |
| Delegate login works, but the site never knows who is signed in (`site_key_rejected`, console: `@engine9/core refused this site's public API key`) | Core's database has no active row for the `publicApiKey` the page sends. A site setup problem, not a visitor one: see [When the API answers `unauthorized`](https://github.com/engine9-ai/core/blob/main/docs/deploy.md#when-the-api-answers-unauthorized). `err.details.reason` says which (`unknown_key`, `inactive_key`, …) |
| Logged in on one page, not another                        | Every page needs the script, `mount()`, and `loginWidget()`. Storage is per Domain, so `www` and non-`www` differ |
| Login button does not appear                              | `loginWidget()` found no `[data-e9-login-widget]` and went to the end of `<body>`. Add the element, or pass `target` |
| Works locally, not in production                          | Production Domain not registered, or the page is server-rendered and `mount()` never ran in the browser |

## A login that answers another request

Every login carries a random `state` that the browser keeps until Delegate
answers. A return whose `state` this browser does not recognize is
`state_mismatch`. It happens when:

- a visitor opens the sign-in email in a different browser or app (a
  phone's mail app, an in-app browser) from the one that asked;
- two tabs started a login, and the older one returns last;
- a visitor uses Back to return to an old popup or redirect.

**Nothing expired, and nothing is wrong with the account.** Treat it as
"sign in again". Do not show "your link expired" or "login failed".

- `mount()` and `loginWidget()` already do this: they drop the result,
  clean the URL, leave the page signed out, and do not call `onError`.
  The next **Login** is silent when the visitor is still signed in to
  Delegate.
- With `handleCallback()` or `requestIdentity()` directly, check for it:

```js
import { isStateMismatch } from '@engine9/id';

try {
  await id.handleCallback();
} catch (err) {
  if (isStateMismatch(err)) showLoginButton(); // or start the login again on a click
  else showError(err);
}
```

- A server callback that sets its own `state` (a cookie, say) should do the
  same: on a missing or different `state`, start the login again instead of
  showing an error, at most once so a browser that drops cookies cannot loop.
  `@engine9/core`'s `/api/auth/callback` and `finishLogin` do this; use
  them rather than writing a callback.

## Connect to an engine9 server (MCP)

A page that shows or changes engine9 data (reports, flows, people) signs the
person in to an engine9 **MCP server** instead of to your own site.
`@engine9/id/mcp` gives you one **Connect to engine9** button: pick a server,
sign in (Delegate, then a consent screen naming your site), pick an account,
and call the server's tools as that person. No server code and nothing to
register.

```js
import { connectMcp, mcpButton } from '@engine9/id/mcp';

const mcp = connectMcp({ servers: ['https://data.engine9.ai/mcp'] });
mcpButton({ mcp, onAccountChange: async () => render(await mcp.call('report', { command: 'list' })) });
```

The full guide, including the wire protocol for clients written without this
library: [docs/mcp.md](./docs/mcp.md).

## Going further

### Custom layout with the lower-level client

`mount()` is a wrapper around `createEngine9Id()` plus `bindContent()`. Use
the pieces directly when you do not want automatic DOM binding:

```js
import { createEngine9Id, isStateMismatch } from '@engine9/id';
import { bindContent } from '@engine9/id/content';

const id = createEngine9Id({ storage: 'local' });
// state_mismatch means "sign in again", not an error (see above).
await id.handleCallback().catch((err) => {
  if (!isStateMismatch(err)) throw err;
});
const binding = bindContent(id, { root: document.querySelector('#app') });
```

### With `@engine9/core`

Once the browser holds an Identity Token, `id.core.login()` posts it to your
core API with a public key. Core resolves `person_id` and roles and can refuse
requests server-side. Call it from the login widget's `onLogin`:

```js
const id = mount({
  core: { apiUrl: 'https://www.example.com', publicApiKey: 'e9publickey_…' },
});
loginWidget({
  id,
  async onLogin() {
    const { session } = await id.core.login();
    return { email: session.fields?.email, level: session.level };
  },
});
const me = await id.core.me();
```

Guides: [with-core](./docs/with-core.md), [declared roles](./docs/declared-roles.md)
(page-local roles that graduate to core segments), [forms](./docs/forms.md)
(person form field names).

### Full client API

`createEngine9Id({ provider?, delegateUrl?, domain?, storage?, core?, fetchImpl?, loginLevel?, loginProviders?, brand?, expiresIn?, maxAge?, warn?, debug? })`

| Method | What it does |
| ------ | ------------ |
| `getIdentity()` | Verified, unexpired token payload, or `null` |
| `getDomainUnid()` | `identity.sub`, else the last stored Domain UNID |
| `requestIdentity({ minLevel, maxLevel?, fields?, prompt?, loginLevel?, brand?, loginHint?, expiresIn?, maxAge?, mode, returnTo?, responseMode? })` | Start login. `popup` opens `/identity/bridge`; `redirect` navigates to `/identity/authorize`. `loginLevel: 2` adds the email sign-in link. `expiresIn` sets Identity Token lifetime in seconds (delegate default 28800 / 8 hours, max 30 days). `maxAge` is the oldest Delegate sign-in this site accepts, in seconds (default 28800 / 8 hours, 300 to 30 days): smaller for a bank, larger for a campaign. See [Sign-in window](docs/protocol.md#sign-in-window-max_age) |
| `handleCallback()` | Read `#delegate_token` or `?delegate_token` on return, verify, store, clean the URL |
| `signIn({ minLevel?, fields?, loginHint?, brand?, returnTo?, … })` | A full-page login. Returns the stored identity, without redirecting, when already signed in at `minLevel`. See [The simple button](#the-simple-button) |
| `finishSignIn({ onSignedIn?, onCoreError? })` | On page load: finish a returning login, run `core.login()` when `core` is set, then `onSignedIn({ identity, session })`. `null` when nothing came back |
| `ensureLevel(n, opts?)` | No-op if already at `n`; otherwise try silently, then interactively |
| `changeDelegateInfo(opts?)` | "Change your Delegate information": `prompt=select` with the current Grant's fields, so the visitor can pick another email address. Options as `requestIdentity`, all optional (default Level 1, popup). `reason: 'access_denied'` on an access-denied message |
| `gate({ minLevel?, maxLevel?, twoFactor?, onAllow?, onBlock?, onChange? })` | Soft content hook; returns unsubscribe |
| `onChange(cb)` | Any identity change; returns unsubscribe |
| `getToken()` | The stored Identity Token (JWT) to send to your server, or `null` |
| `logout({ delegate?, mode? })` | Clear storage; optionally end the delegate session. `mode: 'popup'` uses `/identity/logout/bridge` and stays on the page (redirect if the popup is blocked) |
| `level` / `isAnonymous` | Getters from the stored identity |
| `core.login()` / `core.me()` / `core.changeRole(id)` / `core.fetch(path, init)` | Core API helpers |

Package exports:

- `@engine9/id` — everything below plus `createEngine9Id`, `mount`, `loginWidget`, `verifyIdentityToken`
- `@engine9/id/widget` — `loginWidget` (the main way to log in; see [The login widget](#the-login-widget))
- `@engine9/id/content` — `mount`, `bindContent`, `gateFromElement`, `CONTENT_ATTRIBUTES`
- `@engine9/id/levels` — `LEVELS`, `describeLevel`, `meetsLevel`, `meetsGate`, `fieldsForLevel`
- `@engine9/id/roles` — declared roles: `meetsRequiredAuth`, `evaluateDeclaredRole`, `visibleContent`
- `@engine9/id/forms` — `createPersonForm`, `normalizePersonPayload`, `EMAIL_TYPES`
- `@engine9/id/core` — `createCoreClient`
- `@engine9/id/mcp` — `connectMcp`, `mcpButton`, `isMcpSignedOut`: sign in to an engine9 MCP server and call its tools ([docs/mcp.md](./docs/mcp.md))

The script tag build exposes the same functions on `window.engine9Id`.

### Protocol and security

The wire format is in [docs/protocol.md](./docs/protocol.md) (canonical).
Vocabulary: **User**, **Domain**, **Grant**, **UNID**,
**Domain UNID**, **Identity Level**, **Identity Token**. The JWT claim is
`aud` (RFC 7519) and its value is your Domain.

Verification: ES256 via JWKS, `iss`, `aud` equals this Domain, `exp` ±60s,
optional `nonce`. Popup messages are accepted only from the delegate origin.
Tokens travel in the URL fragment by default so they stay out of server
logs. Details: [docs/security.md](./docs/security.md), [docs/levels.md](./docs/levels.md).

A different issuer can be plugged in with `createEngine9Id({ provider })` as
long as it returns the same Identity shape. This is not OpenID Connect.

## Browser support

Needs `crypto.subtle`, `fetch`, `localStorage` or `sessionStorage`, and
popups for `mode: 'popup'` (with automatic redirect fallback). All current
browsers qualify.

## License

[MIT](./LICENSE). Use, copy, modify, and distribute this code as-is.

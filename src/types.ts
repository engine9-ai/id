export const DEFAULT_DELEGATE_URL = 'https://delegate.network';

export type StorageKind = 'session' | 'local' | 'memory';

export type IdentityMode = 'redirect' | 'popup';

export type Prompt = 'none' | 'select' | 'consent' | 'login';

/**
 * Why the Site sends a signed-in visitor back to Delegate (`reason`).
 * `access_denied`: the Site signed them in but did not let them in. Delegate
 * shows the share screen (it implies `prompt: 'select'`) with a notice in its
 * own words, so the visitor can pick another address or account.
 * `different_account`: the Site knows this address under another Delegate
 * account. Delegate goes straight to its sign-in screen to pick that account.
 */
export type ReturnReason = 'access_denied' | 'different_account';

export type ResponseMode = 'fragment' | 'query';

/**
 * Which delegate sign-in screen a logged-out visitor sees (`login_level`).
 *
 * - `3` (default; `4` is the same screen): trusted providers only (Google,
 *   plus Facebook when `loginProviders` asks and Delegate enables it).
 * - `2`: those providers **or** "Email me a sign-in link".
 *
 * An email link proves the visitor controls the address, which is Level 2
 * (Contact Confirmed) and never more. Delegate ignores `2` when `minLevel` is
 * 3 or higher. The screen does not set the token's Level; `minLevel` and
 * `maxLevel` do. See docs/protocol.md#sign-in-screen-login_level.
 */
export type LoginLevel = 2 | 3 | 4;

/**
 * A sign-in provider Delegate can offer (`login_providers`). Google is the
 * default. Delegate only offers the ones its operator has enabled.
 */
export type LoginProvider = 'google' | 'facebook' | 'microsoft';

/** `login_providers`: names in the order the buttons appear, or a comma list. */
export type LoginProviders = LoginProvider[] | string;

export type FetchImpl = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface IdentityFields {
  display_name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  email_verified?: boolean;
  phone?: string;
  phone_verified?: boolean;
  attributes?: Record<string, unknown>;
}

export interface IdentityAuth {
  provider?: string;
  amr?: string[];
  auth_time?: number;
  two_factor?: boolean;
  /** Engine9 API host Domains only. */
  firebase_uid?: string;
}

export interface IdentityGrant {
  id: string;
  granted_at: string | number;
  requested: string[];
  required: string[];
  shared: string[];
}

/** Verified Identity Token payload (protocol claims). */
export interface Identity {
  /** Domain UNID (`domain:hex`): this person on this Domain. Not the delegate UNID. */
  sub: string;
  /** Earlier Domain UNID for the same person, sent after Delegate merges a browser's UNID. */
  merged_from?: string;
  level: number;
  /** Values of the fields the User shared with this Domain. */
  fields?: IdentityFields;
  auth?: IdentityAuth;
  grant?: IdentityGrant;
  exp: number;
  iss?: string;
  aud?: string | string[];
  iat?: number;
  jti?: string;
  nonce?: string;
  verified_claims?: unknown;
}

/**
 * Where the Core Session lives.
 *
 * `cookie` (recommended for any Site with a server, and required when the
 * server gates pages with `requireRole`): core sets its HttpOnly
 * `e9_session` cookie, the same session its redirect sign-in sets. Each login
 * starts with `POST /auth/begin`, so the Identity Token must carry a nonce
 * core issued to this browser; `core.login()` sends `cookie: true` with the
 * request's `state`. The session token never reaches page script. `apiUrl`
 * must be on the page's own host.
 *
 * `token` (default, for a page with no server routes of its own): core
 * returns the session token, kept in this client's storage and sent as
 * `X-Engine9-Session`. A server gate cannot see it.
 */
export type CoreSessionMode = 'token' | 'cookie';

export interface CoreConfig {
  apiUrl: string;
  publicApiKey: string;
  /** Default `token`. Use `cookie` on a Site with a server. See `CoreSessionMode`. */
  session?: CoreSessionMode;
}

/**
 * Delegate's Google button. `standard`: Google's white button. `brand`: the
 * brand color, "Continue with Google". `skip`: straight to Google on a
 * full-page sign-in where Google is the only choice; `brand` in a popup.
 */
export type SignInGoogleButton = 'standard' | 'brand' | 'skip';

/**
 * How Delegate's sign-in page and email present this site. Sent on each
 * request (`brand_name`, `brand_color`, `brand_logo`, `brand_wordmark`,
 * `brand_background`, `brand_text`, `brand_card`, `brand_card_text`,
 * `brand_font`, `brand_google`); Delegate stores none of it and always shows
 * the Domain next to the name. Invalid values are ignored.
 */
export interface SignInBrand {
  /** Display name, up to 60 characters. Default: the Domain. */
  name?: string;
  /** `#rgb` or `#rrggbb` for buttons. */
  color?: string;
  /** `https` image on this Domain or a subdomain of it, shown about 48px tall. */
  logo?: string;
  /** Wide logo, same rule as `logo`, up to 240px wide on the sign-in page in place of `logo`. */
  wordmark?: string;
  /** `#rgb` or `#rrggbb` for the sign-in page (not the email). */
  background?: string;
  /** `#rgb` or `#rrggbb` text on `background`. Ignored below 4.5:1 contrast. */
  text?: string;
  /** `#rgb` or `#rrggbb` for the card, in place of a tint of `background`. */
  card?: string;
  /** `#rgb` or `#rrggbb` text on `card`. Ignored below 4.5:1 contrast. */
  cardText?: string;
  /** `system`, `sans`, `serif`, `rounded`, `mono`, or a Google Fonts family (`IBM Plex Sans`). */
  font?: string;
  google?: SignInGoogleButton;
}

/** Minimal provider surface accepted on createEngine9Id (avoids circular imports). */
export interface Engine9IdProvider {
  readonly id: string;
  discover(): Promise<DelegateConfiguration>;
  buildAuthorizeUrl(opts: {
    domain: string;
    returnTo: string;
    minLevel?: number;
    maxLevel?: number;
    fields?: string[];
    optionalFields?: string[];
    prompt?: Prompt;
    reason?: ReturnReason;
    loginLevel?: LoginLevel;
    loginProviders?: LoginProviders;
    brand?: SignInBrand;
    loginHint?: string;
    expiresIn?: number;
    maxAge?: number;
    nonce?: string;
    state?: string;
    responseMode?: ResponseMode;
  }): Promise<string> | string;
  buildBridgeUrl?(opts: {
    domain: string;
    minLevel?: number;
    maxLevel?: number;
    fields?: string[];
    optionalFields?: string[];
    prompt?: Prompt;
    reason?: ReturnReason;
    loginLevel?: LoginLevel;
    loginProviders?: LoginProviders;
    brand?: SignInBrand;
    loginHint?: string;
    expiresIn?: number;
    maxAge?: number;
    nonce?: string;
    state?: string;
  }): Promise<string> | string;
  buildLogoutUrl?(opts: {
    domain: string;
    returnTo?: string;
  }): Promise<string> | string;
  buildLogoutBridgeUrl?(opts: { domain: string }): string;
  messageOrigin?(config: DelegateConfiguration): string;
  verifyToken(
    token: string,
    opts: { domain: string; nonce?: string },
  ): Promise<Identity>;
}

export interface Engine9IdConfig {
  /**
   * Identity provider. Default: Delegate via `createDelegateProvider`.
   * Custom providers must return the normalized Identity shape.
   */
  provider?: Engine9IdProvider;
  /** Delegate origin shortcut when using the default provider. Default `https://delegate.network`. */
  delegateUrl?: string;
  /** This consumer domain (`host` or `host:port`). Default from `location`. JWT `aud` must match. */
  domain?: string;
  /** Where to persist the token. Default `session`. */
  storage?: StorageKind;
  /** Optional `@engine9/core` Site API. */
  core?: CoreConfig;
  fetchImpl?: FetchImpl;
  /** Log each login step to the console (`[engine9-id]`). Default `false`. */
  debug?: boolean;
  /**
   * Delegate sign-in screen for every login from this client. Default `3`
   * (trusted providers). `2` also offers an email sign-in link. Each request
   * can override it. See `LoginLevel`.
   */
  loginLevel?: LoginLevel;
  /**
   * Providers Delegate offers for every login from this client, in button
   * order (`['google', 'facebook']`). Default Google only. Delegate drops any
   * provider its operator has not enabled. Each request can override it.
   */
  loginProviders?: LoginProviders;
  /** Name, color, and logo on Delegate's sign-in page and email. Each request can override it. */
  brand?: SignInBrand;
  /**
   * Identity Token lifetime in seconds for every login from this client
   * (`expires_in`). Delegate defaults to 28800 (8 hours) and clamps at 30
   * days. Each request can override it.
   */
  expiresIn?: number;
  /**
   * `max_age` for every login from this client: the most seconds since the
   * visitor last signed in to Delegate that this site accepts. A sign-in
   * older than that signs in again first. Delegate defaults to 28800
   * (8 hours) and clamps it to 300 seconds–30 days: smaller for a bank,
   * larger for a campaign. Each request can override it.
   */
  maxAge?: number;
  /**
  /**
   * Warn on the console (`[engine9-id]`) when Delegate will show its
   * provider screen (popup mode, several providers, or `loginLevel: 2`).
   * Default: on for `localhost` and `127.0.0.1`, and when `debug` is true.
   */
  warn?: boolean;
}

export interface RequestIdentityOptions {
  minLevel: number;
  maxLevel?: number;
  fields?: string[];
  optionalFields?: string[];
  prompt?: Prompt;
  /** Why the Site sends the visitor back. See `ReturnReason`. */
  reason?: ReturnReason;
  /** Sign-in screen for this request. Default: the client's `loginLevel`, else `3`. */
  loginLevel?: LoginLevel;
  /** Providers for this request. Default: the client's `loginProviders`, else Google only. */
  loginProviders?: LoginProviders;
  /** Sign-in branding for this request. Default: the client's `brand`. */
  brand?: SignInBrand;
  /**
   * The visitor's email address, when this site already knows it. Delegate
   * passes it to Google so Google can skip its account chooser.
   */
  loginHint?: string;
  /**
   * Identity Token lifetime in seconds. Default: the client's `expiresIn`.
   * Delegate defaults to 28800 (8 hours) and clamps at 30 days.
   */
  expiresIn?: number;
  /** Oldest Delegate sign-in this request accepts, in seconds (`max_age`). Default: the client's `maxAge`. */
  maxAge?: number;
  mode: IdentityMode;
  returnTo?: string;
  responseMode?: ResponseMode;
}

/**
 * Options for `changeDelegateInfo`. Defaults repeat the current Grant's
 * request: its required fields, its other requested fields as optional,
 * Level 1, popup.
 */
export interface ChangeDelegateInfoOptions {
  /**
   * `'access_denied'` on an access-denied message: Delegate tells the visitor
   * this Site did not let them in with the address they shared.
   * `'different_account'` opens the account picker instead.
   */
  reason?: ReturnReason;
  minLevel?: number;
  maxLevel?: number;
  fields?: string[];
  optionalFields?: string[];
  loginLevel?: LoginLevel;
  loginProviders?: LoginProviders;
  expiresIn?: number;
  /** Oldest Delegate sign-in accepted, in seconds (`max_age`). */
  maxAge?: number;
  mode?: IdentityMode;
  returnTo?: string;
  responseMode?: ResponseMode;
}

export interface EnsureLevelOptions {
  mode?: IdentityMode;
  maxLevel?: number;
  fields?: string[];
  optionalFields?: string[];
  prompt?: Prompt;
  loginLevel?: LoginLevel;
  loginProviders?: LoginProviders;
  expiresIn?: number;
  /** Oldest Delegate sign-in accepted, in seconds (`max_age`). */
  maxAge?: number;
  returnTo?: string;
  responseMode?: ResponseMode;
}

/**
 * Options for `signIn`: a full-page login that goes straight to Google and
 * brings the visitor back signed in. Everything is optional.
 */
export interface SignInOptions {
  /** Level to ask for. Default `1`. */
  minLevel?: number;
  maxLevel?: number;
  /** Required fields. Default: Delegate's (`display_name`, `email`). */
  fields?: string[];
  optionalFields?: string[];
  /** The visitor's email address if you already know it (skips Google's account chooser). */
  loginHint?: string;
  loginLevel?: LoginLevel;
  loginProviders?: LoginProviders;
  /** Sign-in branding. Delegate opens a single provider by itself. */
  brand?: SignInBrand;
  expiresIn?: number;
  /** Oldest Delegate sign-in accepted, in seconds (`max_age`). */
  maxAge?: number;
  /** Page Delegate returns to. Default: this page. */
  returnTo?: string;
  responseMode?: ResponseMode;
}

/** What `finishSignIn` hands back and to `onSignedIn`. */
export interface SignedIn {
  identity: Identity;
  /** The `@engine9/core` session, when `core` is configured and its login succeeded. */
  session?: CoreSession;
}

/** Options for `finishSignIn`. */
export interface FinishSignInOptions {
  /**
   * Runs after the Identity Token is verified and `core.login()` has
   * finished (when `core` is configured).
   */
  onSignedIn?: (result: SignedIn) => void | Promise<void>;
  /**
   * Called when `core.login()` fails. The Identity Token is still stored, so
   * the visitor is signed in on this page; `onSignedIn` then runs without a
   * `session`. Default: `finishSignIn` rejects with the error and does not
   * call `onSignedIn`.
   */
  onCoreError?: (error: unknown, identity: Identity) => void | Promise<void>;
}

export interface Jwk {
  kty: string;
  crv?: string;
  x?: string;
  y?: string;
  kid?: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

export interface Jwks {
  keys: Jwk[];
}

export interface DelegateConfiguration {
  issuer: string;
  jwks_uri: string;
  identity_authorize_endpoint: string;
  identity_bridge_endpoint: string;
  logout_endpoint: string;
  logout_bridge_endpoint?: string;
  fields_endpoint?: string;
  levels_supported?: number[];
  token_signing_alg_values_supported?: string[];
}

export interface CoreSession {
  personId?: number;
  roles?: string[];
  domainUnid?: string;
  level?: number;
  fields?: IdentityFields;
  auth?: IdentityAuth;
  exp?: number;
  [key: string]: unknown;
}

export interface CoreLoginResult {
  /** The Core Session token. Absent with `session: 'cookie'`: the session is the HttpOnly cookie. */
  token?: string;
  session: CoreSession;
}

export interface CoreClient {
  /** How the Core Session is kept: core's HttpOnly cookie, or a token in this page's storage. */
  readonly session: 'cookie' | 'token';
  /** `session: 'cookie'` only: `POST /auth/begin`, a state and nonce core bound to this browser. Login calls it for you. */
  begin(): Promise<{ state: string; nonce: string }>;
  /**
   * Exchange the Identity Token for a Core Session. A sign-in core stops
   * throws `login_reassigned`, `login_locked`, or `sign_in_off` (`isLoginStop`).
   */
  login(): Promise<CoreLoginResult>;
  /**
   * `session: 'cookie'` only: the Identity Token just obtained (a second
   * Delegate account) becomes another sign-in of the signed-in person
   * (`POST /auth/add-address`).
   */
  addAddress(): Promise<{ ok: true; person_id?: number }>;
  /** Stop signing in with one of the signed-in person's own addresses (`POST /auth/retire-address`). */
  retireAddress(email: string): Promise<void>;
  me(): Promise<CoreSession>;
  changeRole(roleId: string): Promise<CoreLoginResult>;
  /** `POST /auth/logout`: ends the Core Session (and clears the cookie). `logout()` calls it with `session: 'cookie'`. */
  logout(): Promise<void>;
  fetch(path: string, init?: RequestInit): Promise<Response>;
}

/**
 * Soft content gate with hooks. `minLevel`, `maxLevel`, and `twoFactor` are
 * the conditions (see `meetsGate`). One of `onAllow` / `onBlock` runs right
 * away and again whenever the stored identity changes.
 */
export interface GateOptions {
  minLevel?: number;
  maxLevel?: number;
  twoFactor?: boolean;
  /** The visitor meets the gate. */
  onAllow?: (identity: Identity | null) => void;
  /** The visitor does not meet the gate (or has no identity). */
  onBlock?: (identity: Identity | null) => void;
  /** Runs on every evaluation with the result. */
  onChange?: (allowed: boolean, identity: Identity | null) => void;
}

export interface LogoutOptions {
  /** Also end the visitor's Delegate session. Default `false` (this website only). */
  delegate?: boolean;
  /**
   * How to reach Delegate when `delegate` is true. `redirect` (default) sends
   * this page to `/identity/logout` and back. `popup` ends the session in a
   * small window and stays on this page; it falls back to redirect when blocked.
   */
  mode?: IdentityMode;
}

export interface Engine9Id {
  getDomainUnid(): Promise<string>;
  getIdentity(): Identity | null;
  /** The stored Identity Token (JWT) for a Site server to verify, or null when there is none. */
  getToken(): string | null;
  requestIdentity(opts: RequestIdentityOptions): Promise<Identity | void>;
  handleCallback(): Promise<Identity | null>;
  ensureLevel(n: number, opts?: EnsureLevelOptions): Promise<Identity | void>;
  /**
   * One call for a "Log in" button: a full-page login. Delegate opens a
   * single provider by itself, then shows its share screen on a first visit.
   * If the visitor is already signed in at `minLevel`, it resolves with
   * the stored identity and starts nothing. Pair it with `finishSignIn()` on
   * page load.
   */
  signIn(opts?: SignInOptions): Promise<Identity | void>;
  /**
   * Call on every page load. Finishes a login that returned to this page
   * (`handleCallback()`), runs `core.login()` when `core` is configured, then
   * `onSignedIn`. Resolves `null` when no login came back.
   */
  finishSignIn(opts?: FinishSignInOptions): Promise<SignedIn | null>;
  /**
   * "Change your Delegate information": reopen delegate's consent page
   * (`prompt=select`) so a signed-in visitor can pick another email address
   * or change what they share. Resolves with the re-issued identity.
   */
  changeDelegateInfo(opts?: ChangeDelegateInfoOptions): Promise<Identity | void>;
  /**
   * Forget the identity on this website (synchronously), and optionally end
   * the Delegate session. Resolves when Delegate has answered a popup logout.
   */
  logout(opts?: LogoutOptions): Promise<void>;
  onChange(cb: (identity: Identity | null) => void): () => void;
  /**
   * Show or block content by Identity Level. Evaluates now and on every
   * identity change; returns an unsubscribe function. Soft only: anyone can
   * edit the page. Never authorize privileged actions from a gate.
   */
  gate(opts: GateOptions): () => void;
  readonly level: number;
  readonly isAnonymous: boolean;
  readonly core?: CoreClient;
}

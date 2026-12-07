import type { LoginProviders, SignInBrand } from './types';

export function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/**
 * Canonical login consumer id: lowercased host, or `host:port` when `URL.port`
 * is non-empty (default https/http ports omitted).
 */
export function domainFromUrl(urlOrOrigin: string): string | null {
  try {
    const u = new URL(urlOrOrigin);
    const hostname = u.hostname.toLowerCase();
    if (!hostname) return null;
    return u.port ? `${hostname}:${u.port}` : hostname;
  } catch {
    return null;
  }
}

/**
 * True for a plain `http:` page that is not `localhost` / `127.0.0.1`.
 * Login refuses these pages: Delegate only returns Identity Tokens to https
 * (or local development), and browsers withhold WebCrypto there anyway.
 */
export function isInsecureUrl(href: string): boolean {
  try {
    const u = new URL(href);
    if (u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1';
  } catch {
    return false;
  }
}

export interface AuthorizeUrlOptions {
  delegateUrl: string;
  domain: string;
  returnTo: string;
  minLevel?: number;
  maxLevel?: number;
  fields?: string[] | string;
  optionalFields?: string[] | string;
  prompt?: string;
  /** `reason`: why the Site sends the visitor back (`access_denied`). Implies `prompt=select`. */
  reason?: string;
  /** `login_level`: delegate sign-in screen. `2` adds an email sign-in link. */
  loginLevel?: number;
  /** `login_providers`: sign-in buttons Delegate offers (`google,facebook`). Default Google only. */
  loginProviders?: LoginProviders;
  /** `brand_name`, `brand_color`, `brand_logo`, `brand_wordmark`, `brand_background`, `brand_text`, `brand_card`, `brand_card_text`, `brand_font`, `brand_google`. */
  brand?: SignInBrand;
  /** `login_hint`: the visitor's email, passed to Google so it can skip the account chooser. */
  loginHint?: string;
  /**
   * Identity Token lifetime in seconds (`expires_in`). Delegate defaults to
   * 28800 (8 hours) and clamps at 30 days.
   */
  expiresIn?: number;
  /**
   * `max_age`: the most seconds since the visitor last signed in to Delegate
   * that this site accepts. Older sign-ins sign in again first. Delegate
   * defaults to 28800 (8 hours) and clamps it to 300 seconds–30 days.
   */
  maxAge?: number;
  nonce?: string;
  state?: string;
  responseMode?: 'fragment' | 'query';
  authorizeEndpoint?: string;
}

export interface BridgeUrlOptions {
  delegateUrl: string;
  domain: string;
  minLevel?: number;
  maxLevel?: number;
  fields?: string[] | string;
  optionalFields?: string[] | string;
  prompt?: string;
  reason?: string;
  loginLevel?: number;
  loginProviders?: LoginProviders;
  brand?: SignInBrand;
  /** `login_hint`: the visitor's email, passed to Google so it can skip the account chooser. */
  loginHint?: string;
  /** Identity Token lifetime in seconds (`expires_in`). */
  expiresIn?: number;
  /**
   * `max_age`: the most seconds since the visitor last signed in to Delegate
   * that this site accepts. Older sign-ins sign in again first. Delegate
   * defaults to 28800 (8 hours) and clamps it to 300 seconds–30 days.
   */
  maxAge?: number;
  nonce?: string;
  state?: string;
  bridgeEndpoint?: string;
}

export interface LogoutUrlOptions {
  delegateUrl: string;
  domain: string;
  returnTo?: string;
  logoutEndpoint?: string;
}

function setOptional(
  params: URLSearchParams,
  key: string,
  value: string | number | undefined,
): void {
  if (value === undefined || value === '') return;
  params.set(key, String(value));
}

function setBrand(params: URLSearchParams, brand?: SignInBrand): void {
  if (!brand) return;
  setOptional(params, 'brand_name', brand.name?.trim());
  setOptional(params, 'brand_color', brand.color?.trim());
  setOptional(params, 'brand_logo', brand.logo?.trim());
  setOptional(params, 'brand_wordmark', brand.wordmark?.trim());
  setOptional(params, 'brand_background', brand.background?.trim());
  setOptional(params, 'brand_text', brand.text?.trim());
  setOptional(params, 'brand_card', brand.card?.trim());
  setOptional(params, 'brand_card_text', brand.cardText?.trim());
  setOptional(params, 'brand_font', brand.font?.trim());
  setOptional(params, 'brand_google', brand.google);
}

function fieldsParam(fields?: string[] | string): string | undefined {
  if (!fields) return undefined;
  return Array.isArray(fields) ? fields.join(',') : fields;
}

function providersParam(providers?: LoginProviders): string | undefined {
  if (!providers) return undefined;
  const list = Array.isArray(providers) ? providers.join(',') : providers;
  return list.trim() || undefined;
}

/** Build GET /identity/authorize. Query param is `domain` (not audience). */
export function authorizeUrl(opts: AuthorizeUrlOptions): string {
  const base =
    opts.authorizeEndpoint ?? `${trimSlash(opts.delegateUrl)}/identity/authorize`;
  const url = new URL(base);
  url.searchParams.set('domain', opts.domain);
  url.searchParams.set('return_to', opts.returnTo);
  setOptional(url.searchParams, 'min_level', opts.minLevel);
  setOptional(url.searchParams, 'max_level', opts.maxLevel);
  setOptional(url.searchParams, 'fields', fieldsParam(opts.fields));
  setOptional(url.searchParams, 'optional_fields', fieldsParam(opts.optionalFields));
  setOptional(url.searchParams, 'prompt', opts.prompt);
  setOptional(url.searchParams, 'reason', opts.reason);
  setOptional(url.searchParams, 'login_level', opts.loginLevel);
  setOptional(url.searchParams, 'login_providers', providersParam(opts.loginProviders));
  setBrand(url.searchParams, opts.brand);
  setOptional(url.searchParams, 'login_hint', opts.loginHint?.trim());
  setOptional(url.searchParams, 'expires_in', opts.expiresIn);
  setOptional(url.searchParams, 'max_age', opts.maxAge);
  setOptional(url.searchParams, 'nonce', opts.nonce);
  setOptional(url.searchParams, 'state', opts.state);
  setOptional(url.searchParams, 'response_mode', opts.responseMode);
  return url.toString();
}

/** Build GET /identity/bridge for the popup chooser. */
export function bridgeUrl(opts: BridgeUrlOptions): string {
  const base =
    opts.bridgeEndpoint ?? `${trimSlash(opts.delegateUrl)}/identity/bridge`;
  const url = new URL(base);
  url.searchParams.set('domain', opts.domain);
  setOptional(url.searchParams, 'min_level', opts.minLevel);
  setOptional(url.searchParams, 'max_level', opts.maxLevel);
  setOptional(url.searchParams, 'fields', fieldsParam(opts.fields));
  setOptional(url.searchParams, 'optional_fields', fieldsParam(opts.optionalFields));
  setOptional(url.searchParams, 'prompt', opts.prompt);
  setOptional(url.searchParams, 'reason', opts.reason);
  setOptional(url.searchParams, 'login_level', opts.loginLevel);
  setOptional(url.searchParams, 'login_providers', providersParam(opts.loginProviders));
  setBrand(url.searchParams, opts.brand);
  setOptional(url.searchParams, 'login_hint', opts.loginHint?.trim());
  setOptional(url.searchParams, 'expires_in', opts.expiresIn);
  setOptional(url.searchParams, 'max_age', opts.maxAge);
  setOptional(url.searchParams, 'nonce', opts.nonce);
  setOptional(url.searchParams, 'state', opts.state);
  return url.toString();
}

/** Build GET /identity/logout. */
export function logoutUrl(opts: LogoutUrlOptions): string {
  const base =
    opts.logoutEndpoint ?? `${trimSlash(opts.delegateUrl)}/identity/logout`;
  const url = new URL(base);
  url.searchParams.set('domain', opts.domain);
  setOptional(url.searchParams, 'return_to', opts.returnTo);
  return url.toString();
}

export interface LogoutBridgeUrlOptions {
  delegateUrl: string;
  domain: string;
  logoutBridgeEndpoint?: string;
}

/** Build GET /identity/logout/bridge (popup logout). */
export function logoutBridgeUrl(opts: LogoutBridgeUrlOptions): string {
  const base =
    opts.logoutBridgeEndpoint ?? `${trimSlash(opts.delegateUrl)}/identity/logout/bridge`;
  const url = new URL(base);
  url.searchParams.set('domain', opts.domain);
  return url.toString();
}

export interface DelegateCallback {
  token?: string;
  state?: string;
  error?: string;
}

function paramsFrom(part: string, strip: '#' | '?'): URLSearchParams {
  const raw = part.startsWith(strip) ? part.slice(1) : part;
  return new URLSearchParams(raw);
}

/**
 * Read `delegate_token` / `state` / `error` from a hash (default) or query.
 * Hash wins when both are present.
 */
export function parseDelegateCallback(
  source?: { hash?: string; search?: string; href?: string } | string,
): DelegateCallback | null {
  let hash = '';
  let search = '';
  if (typeof source === 'string') {
    try {
      const url = new URL(source);
      hash = url.hash;
      search = url.search;
    } catch {
      return null;
    }
  } else if (source) {
    if (source.href && !source.hash && !source.search) {
      try {
        const url = new URL(source.href);
        hash = url.hash;
        search = url.search;
      } catch {
        hash = source.hash ?? '';
        search = source.search ?? '';
      }
    } else {
      hash = source.hash ?? '';
      search = source.search ?? '';
    }
  } else if (typeof location !== 'undefined') {
    hash = location.hash ?? '';
    search = location.search ?? '';
  }

  const fromHash = paramsFrom(hash, '#');
  const fromSearch = paramsFrom(search, '?');
  const token =
    fromHash.get('delegate_token') || fromSearch.get('delegate_token') || undefined;
  const error = fromSearch.get('error') || fromHash.get('error') || undefined;
  const state = fromHash.get('state') || fromSearch.get('state') || undefined;
  if (!token && !error) return null;
  return { token, error, state };
}

export function stripCallbackParams(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('delegate_token');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  if (url.hash) {
    const hashParams = paramsFrom(url.hash, '#');
    if (
      hashParams.has('delegate_token') ||
      hashParams.has('state') ||
      hashParams.has('error')
    ) {
      hashParams.delete('delegate_token');
      hashParams.delete('state');
      hashParams.delete('error');
      const leftover = hashParams.toString();
      url.hash = leftover ? leftover : '';
    }
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

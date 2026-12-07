import { createCoreClient, CORE_MIN_LEVEL } from './core';
import {
  DelegateIdentityError,
  delegateReturnedError,
  insecureDomainError,
  STATE_MISMATCH,
} from './errors';
import { meetsGate, meetsLevel } from './levels';
import { createDebugLog } from './log';
import { defaultConfiguration } from './discovery';
import { openBlankPopup, openIdentityPopup, openLogoutPopup } from './popup';
import { createDelegateProvider } from './provider';
import { randomId } from './random';
import { isLocalPage, skipDowngrades } from './skip';
import { createStorage, isPersistentStore, STORAGE_KEYS } from './storage';
import type {
  ChangeDelegateInfoOptions,
  Engine9Id,
  Engine9IdConfig,
  Engine9IdProvider,
  EnsureLevelOptions,
  FetchImpl,
  FinishSignInOptions,
  GateOptions,
  Identity,
  LogoutOptions,
  RequestIdentityOptions,
  SignedIn,
  SignInOptions,
} from './types';
import { DEFAULT_DELEGATE_URL } from './types';
import {
  domainFromUrl,
  isInsecureUrl,
  parseDelegateCallback,
  stripCallbackParams,
  trimSlash,
} from './url';
import { CLOCK_SKEW_SECONDS } from './verify';

function defaultFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  if (typeof fetch !== 'function') {
    throw new DelegateIdentityError('invalid_request', 'fetch is required');
  }
  return fetch(input, init);
}

function currentDomain(): string {
  if (typeof location === 'undefined') return '';
  return domainFromUrl(location.href) ?? '';
}

function currentHref(): string {
  return typeof location !== 'undefined' ? location.href : '';
}

function isUnexpired(identity: Identity, now = Date.now() / 1000): boolean {
  return typeof identity.exp === 'number' && now <= identity.exp + CLOCK_SKEW_SECONDS;
}

function readStoredIdentity(raw: string | null): Identity | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Identity;
    if (!parsed || typeof parsed.sub !== 'string') return null;
    if (!isUnexpired(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function assignLocation(url: string): void {
  if (typeof location === 'undefined' || typeof location.assign !== 'function') {
    throw new DelegateIdentityError('invalid_request', 'location.assign is not available');
  }
  location.assign(url);
}

function resolveProvider(
  config: Engine9IdConfig,
  fetchImpl: FetchImpl,
): Engine9IdProvider {
  if (config.provider) return config.provider;
  return createDelegateProvider({
    delegateUrl: trimSlash(config.delegateUrl ?? DEFAULT_DELEGATE_URL),
    fetchImpl,
  });
}

export function createEngine9Id(config: Engine9IdConfig = {}): Engine9Id {
  const domain = config.domain ?? currentDomain();
  const storage = createStorage(config.storage ?? 'session');
  const fetchImpl: FetchImpl = config.fetchImpl ?? defaultFetch;
  const provider = resolveProvider(config, fetchImpl);
  const log = createDebugLog(config.debug);
  const listeners = new Set<(identity: Identity | null) => void>();
  const warned = new Set<string>();

  const warnDowngrades = (reasons: string[]): void => {
    const on = config.warn ?? (config.debug === true || isLocalPage(currentHref()));
    if (!on || typeof console === 'undefined') return;
    for (const reason of reasons) {
      if (warned.has(reason)) continue;
      warned.add(reason);
      console.warn('[engine9-id]', reason);
    }
  };

  const notify = (identity: Identity | null): void => {
    for (const cb of listeners) cb(identity);
  };

  const persist = (identity: Identity, token: string): void => {
    storage.set(STORAGE_KEYS.token, token);
    storage.set(STORAGE_KEYS.identity, JSON.stringify(identity));
    storage.set(STORAGE_KEYS.domainUnid, identity.sub);
    notify(identity);
  };

  const getIdentity = (): Identity | null =>
    readStoredIdentity(storage.get(STORAGE_KEYS.identity));

  const verifyAndStore = async (token: string, nonce?: string): Promise<Identity> => {
    log('verify', { domain, tokenLength: token.length, nonce: Boolean(nonce) });
    let identity: Identity;
    try {
      identity = await provider.verifyToken(token, { domain, nonce });
    } catch (err) {
      log('verify:failed', {
        code: err instanceof DelegateIdentityError ? err.code : undefined,
        message: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
    log('verify:ok', { level: identity.level, exp: identity.exp });
    persist(identity, token);
    return identity;
  };

  const stateMismatch = (expected: string | null | undefined, received: string | undefined) =>
    new DelegateIdentityError(
      STATE_MISMATCH,
      'This login answers a request this browser did not start or no longer has (another tab, an older popup or redirect, or an email link opened in another browser). Nothing expired; sign in again.',
      { step: 'state', expected: expected ?? null, received: received ?? null },
    );

  // With a cookie session core issues the nonce, so the token can only finish
  // a sign-in this browser began with core (see CoreSessionMode).
  const serverNonce = Boolean(config.core && config.core.session === 'cookie');
  // Core signs nobody in below Identity Level 2, so a client connected to
  // core never asks Delegate for less (a lower request would be refused).
  const levelFloor = (n: number | undefined): number | undefined =>
    config.core ? Math.max(CORE_MIN_LEVEL, n ?? 0) : n;

  const beginRequest = async (): Promise<{ nonce: string; state: string }> => {
    const { nonce, state } =
      serverNonce && core ? await core.begin() : { nonce: randomId(), state: randomId() };
    storage.set(STORAGE_KEYS.nonce, nonce);
    storage.set(STORAGE_KEYS.state, state);
    return { nonce, state };
  };

  /** Verify a returned token, and keep its request's `state` for a cookie login. */
  const finishReturn = async (token: string, nonce: string | undefined, state: string | null) => {
    const identity = await verifyAndStore(token, nonce);
    if (state) storage.set(STORAGE_KEYS.loginState, state);
    else storage.remove(STORAGE_KEYS.loginState);
    return identity;
  };

  const requestIdentity = async (
    opts: RequestIdentityOptions,
  ): Promise<Identity | void> => {
    if (!domain) {
      throw new DelegateIdentityError('invalid_domain', 'createEngine9Id requires domain');
    }
    const returnTo = opts.returnTo ?? currentHref();
    const insecure = [currentHref(), returnTo].find(isInsecureUrl);
    if (insecure) {
      log('request:insecure', { url: insecure });
      throw insecureDomainError(insecure);
    }
    // A popup must open inside the click. Asking core for its nonce first is a
    // network round trip, so open the window empty now and point it at
    // Delegate once core answers.
    const preopened =
      serverNonce && opts.mode !== 'redirect' && provider.buildBridgeUrl ? openBlankPopup(log) : undefined;
    let begun: { nonce: string; state: string };
    try {
      begun = await beginRequest();
    } catch (err) {
      preopened?.close();
      throw err;
    }
    const { nonce, state } = begun;
    const minLevel = levelFloor(opts.minLevel);
    const loginLevel = opts.loginLevel ?? config.loginLevel;
    const loginProviders = opts.loginProviders ?? config.loginProviders;
    const brand = opts.brand ?? config.brand;
    const expiresIn = opts.expiresIn ?? config.expiresIn;
    const maxAge = opts.maxAge ?? config.maxAge;
    warnDowngrades(
      skipDowngrades({
        mode: opts.mode,
        brand,
        loginProviders,
        loginLevel,
        minLevel,
        prompt: opts.prompt,
        fields: opts.fields,
        optionalFields: opts.optionalFields,
      }),
    );
    log('request', {
      mode: opts.mode,
      domain,
      minLevel,
      maxLevel: opts.maxLevel,
      prompt: opts.prompt,
      reason: opts.reason,
      loginLevel,
      expiresIn,
      maxAge,
      fields: opts.fields,
    });
    const shared = {
      domain,
      minLevel,
      maxLevel: opts.maxLevel,
      fields: opts.fields,
      optionalFields: opts.optionalFields,
      prompt: opts.prompt,
      reason: opts.reason,
      loginLevel,
      loginProviders,
      brand,
      loginHint: opts.loginHint,
      expiresIn,
      maxAge,
      nonce,
      state,
    };

    if (opts.mode === 'redirect') {
      log('redirect', { returnTo });
      assignLocation(
        await provider.buildAuthorizeUrl({
          ...shared,
          returnTo,
          responseMode: opts.responseMode,
        }),
      );
      return;
    }

    if (!provider.buildBridgeUrl) {
      assignLocation(
        await provider.buildAuthorizeUrl({
          ...shared,
          returnTo,
          responseMode: opts.responseMode,
        }),
      );
      return;
    }

    let discovery;
    try {
      discovery = await provider.discover();
    } catch (err) {
      log('discovery:failed', { message: err instanceof Error ? err.message : String(err) });
      throw err;
    }
    const popupUrl = await provider.buildBridgeUrl(shared);
    const expectedOrigin = provider.messageOrigin
      ? provider.messageOrigin(discovery)
      : new URL(discovery.issuer).origin;
    log('discovery', { issuer: discovery.issuer, expectedOrigin });
    const message = await openIdentityPopup({
      url: popupUrl,
      expectedOrigin,
      log,
      popup: preopened,
    });
    if (!message) {
      log('popup:fallback_to_redirect', { returnTo });
      assignLocation(
        await provider.buildAuthorizeUrl({
          ...shared,
          returnTo,
          responseMode: opts.responseMode,
        }),
      );
      return;
    }
    if (message.state && message.state !== state) {
      throw stateMismatch(state, message.state);
    }
    storage.remove(STORAGE_KEYS.nonce);
    storage.remove(STORAGE_KEYS.state);
    return finishReturn(message.token, nonce, state);
  };

  const handleCallback = async (): Promise<Identity | null> => {
    const loc =
      typeof location !== 'undefined'
        ? { href: location.href, hash: location.hash, search: location.search }
        : undefined;
    const parsed = parseDelegateCallback(loc);
    if (!parsed) return null;
    log('callback', { error: parsed.error, token: Boolean(parsed.token), state: Boolean(parsed.state) });

    const clean = (): void => {
      if (typeof location === 'undefined' || typeof history === 'undefined') return;
      history.replaceState(history.state, '', stripCallbackParams(location.href));
    };

    try {
      if (parsed.error) {
        throw delegateReturnedError(parsed.error, { step: 'callback', state: parsed.state });
      }
      if (!parsed.token) return null;
      const expectedState = storage.get(STORAGE_KEYS.state);
      // A state with nothing pending is someone else's request, unless the
      // store forgot it (memory storage loses it on every redirect).
      const unrecognized = expectedState
        ? parsed.state !== expectedState
        : Boolean(parsed.state) && isPersistentStore(storage);
      if (unrecognized) {
        log('callback:state_mismatch', { pending: Boolean(expectedState) });
        throw stateMismatch(expectedState, parsed.state);
      }
      const nonce = storage.get(STORAGE_KEYS.nonce) ?? undefined;
      const identity = await finishReturn(parsed.token, nonce, expectedState ?? parsed.state ?? null);
      storage.remove(STORAGE_KEYS.nonce);
      storage.remove(STORAGE_KEYS.state);
      return identity;
    } finally {
      clean();
    }
  };

  const ensureLevel = async (
    n: number,
    opts: EnsureLevelOptions = {},
  ): Promise<Identity | void> => {
    n = levelFloor(n) as number;
    const current = getIdentity();
    if (meetsLevel(current, n)) return current ?? undefined;
    const mode = opts.mode ?? 'popup';
    if (!current) {
      try {
        const silent = await requestIdentity({
          minLevel: n,
          maxLevel: opts.maxLevel,
          fields: opts.fields,
          optionalFields: opts.optionalFields,
          mode,
          returnTo: opts.returnTo,
          responseMode: opts.responseMode,
          prompt: 'none',
          loginLevel: opts.loginLevel,
          loginProviders: opts.loginProviders,
          expiresIn: opts.expiresIn,
          maxAge: opts.maxAge,
        });
        if (silent && meetsLevel(silent, n)) return silent;
      } catch (err) {
        log('silent:failed', {
          code: err instanceof DelegateIdentityError ? err.code : undefined,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return requestIdentity({
      minLevel: n,
      maxLevel: opts.maxLevel,
      fields: opts.fields,
      optionalFields: opts.optionalFields,
      mode,
      returnTo: opts.returnTo,
      responseMode: opts.responseMode,
      prompt: opts.prompt,
      loginLevel: opts.loginLevel,
      loginProviders: opts.loginProviders,
      expiresIn: opts.expiresIn,
      maxAge: opts.maxAge,
    });
  };

  const changeDelegateInfo = (
    opts: ChangeDelegateInfoOptions = {},
  ): Promise<Identity | void> => {
    const grant = getIdentity()?.grant;
    const required = grant?.required?.length ? grant.required : undefined;
    const optional = grant?.requested?.filter((name) => !grant.required?.includes(name));
    return requestIdentity({
      minLevel: opts.minLevel ?? 1,
      maxLevel: opts.maxLevel,
      fields: opts.fields ?? required,
      optionalFields: opts.optionalFields ?? (optional?.length ? optional : undefined),
      mode: opts.mode ?? 'popup',
      returnTo: opts.returnTo,
      responseMode: opts.responseMode,
      prompt: 'select',
      reason: opts.reason,
      loginLevel: opts.loginLevel,
      loginProviders: opts.loginProviders,
      expiresIn: opts.expiresIn,
      maxAge: opts.maxAge,
    });
  };

  const logout = async (opts: LogoutOptions = {}): Promise<void> => {
    storage.clearIdentity();
    notify(null);
    // A cookie session lives on the server; clearing this page's storage does not end it.
    // Started, not awaited, so Delegate's logout popup still opens inside the click.
    const coreLogout = serverNonce && core ? core.logout() : Promise.resolve();
    if (!opts.delegate) return coreLogout;
    if (opts.mode === 'popup' && provider.buildLogoutBridgeUrl) {
      const delegateBase = trimSlash(config.delegateUrl ?? DEFAULT_DELEGATE_URL);
      const result = await openLogoutPopup({
        url: provider.buildLogoutBridgeUrl({ domain }),
        expectedOrigin:
          provider.messageOrigin?.(defaultConfiguration(delegateBase)) ??
          new URL(delegateBase).origin,
        log,
      });
      if (result) return coreLogout;
      log('logout_popup:fallback_to_redirect', {});
    }
    const built = provider.buildLogoutUrl?.({
      domain,
      returnTo: currentHref(),
    });
    // Leaving the page would cancel the core request.
    await coreLogout;
    if (built !== undefined) assignLocation(await built);
  };

  const signIn = async (opts: SignInOptions = {}): Promise<Identity | void> => {
    const minLevel = levelFloor(opts.minLevel ?? 1) as number;
    const current = getIdentity();
    if (meetsLevel(current, minLevel)) return current ?? undefined;
    return requestIdentity({
      minLevel,
      maxLevel: opts.maxLevel,
      fields: opts.fields,
      optionalFields: opts.optionalFields,
      loginHint: opts.loginHint,
      loginLevel: opts.loginLevel,
      loginProviders: opts.loginProviders,
      brand: opts.brand ?? config.brand,
      expiresIn: opts.expiresIn,
      maxAge: opts.maxAge,
      returnTo: opts.returnTo,
      responseMode: opts.responseMode,
      mode: 'redirect',
    });
  };

  const core = config.core
    ? createCoreClient({
        ...config.core,
        fetchImpl,
        getDelegateToken: () => storage.get(STORAGE_KEYS.token),
        getSessionToken: () => storage.get(STORAGE_KEYS.coreSession),
        setSessionToken: (token) => {
          if (token) storage.set(STORAGE_KEYS.coreSession, token);
          else storage.remove(STORAGE_KEYS.coreSession);
        },
        getLoginState: () => storage.get(STORAGE_KEYS.loginState),
        clearLoginState: () => storage.remove(STORAGE_KEYS.loginState),
      })
    : undefined;

  const finishSignIn = async (opts: FinishSignInOptions = {}): Promise<SignedIn | null> => {
    const identity = await handleCallback();
    if (!identity) return null;
    let session: SignedIn['session'];
    if (core) {
      try {
        session = (await core.login()).session;
      } catch (err) {
        log('core_login:failed', { message: err instanceof Error ? err.message : String(err) });
        if (!opts.onCoreError) throw err;
        await opts.onCoreError(err, identity);
      }
    }
    const result: SignedIn = { identity, session };
    await opts.onSignedIn?.(result);
    return result;
  };

  return {
    async getDomainUnid(): Promise<string> {
      const identity = getIdentity();
      if (identity?.sub) return identity.sub;
      const stored = storage.get(STORAGE_KEYS.domainUnid);
      if (stored) return stored;
      throw new DelegateIdentityError(
        'login_required',
        'No Domain UNID available. Call requestIdentity() first.',
      );
    },
    getIdentity,
    getToken: () => (getIdentity() ? storage.get(STORAGE_KEYS.token) : null),
    requestIdentity,
    handleCallback,
    ensureLevel,
    signIn,
    finishSignIn,
    changeDelegateInfo,
    logout,
    onChange(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    gate(opts: GateOptions) {
      const evaluate = (identity: Identity | null): void => {
        const allowed = meetsGate(opts, identity);
        if (allowed) opts.onAllow?.(identity);
        else opts.onBlock?.(identity);
        opts.onChange?.(allowed, identity);
      };
      evaluate(getIdentity());
      listeners.add(evaluate);
      return () => {
        listeners.delete(evaluate);
      };
    },
    get level() {
      return getIdentity()?.level ?? 0;
    },
    get isAnonymous() {
      const identity = getIdentity();
      return !identity || identity.level === 0;
    },
    core,
  };
}

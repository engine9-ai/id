import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Engine9Id, Identity } from '../src/types';
import { loginWidget, type LoginWidget } from '../src/widget';
import { DelegateIdentityError } from '../src/errors';

function identity(overrides: Partial<Identity> = {}): Identity {
  return {
    sub: 'site.example:abc',
    level: 3,
    exp: Math.floor(Date.now() / 1000) + 3600,
    fields: { email: 'alex@example.com', display_name: 'Alex' },
    auth: { two_factor: false },
    ...overrides,
  };
}

/** A client whose popups resolve immediately with `next`. */
function fakeId(initial: Identity | null = null) {
  let current = initial;
  const listeners = new Set<(i: Identity | null) => void>();
  const set = (next: Identity | null) => {
    current = next;
    for (const cb of listeners) cb(next);
  };
  const id = {
    getIdentity: () => current,
    getToken: () => (current ? 'jwt-token' : null),
    requestIdentity: vi.fn(async () => {
      set(identity());
      return current!;
    }),
    changeDelegateInfo: vi.fn(async () => {
      set(identity({ fields: { email: 'work@example.com' } }));
      return current!;
    }),
    logout: vi.fn(async () => set(null)),
    onChange: (cb: (i: Identity | null) => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    handleCallback: vi.fn(async () => null),
  };
  return id as typeof id & Engine9Id;
}

const ROLES = [
  { id: 'vip', name: 'VIP', requiredAuth: { minLevel: 1 } },
  { id: 'admin', name: 'Admin', requiredAuth: { minLevel: 3 } },
];

let widget: LoginWidget | undefined;

function parts(w: LoginWidget) {
  const root = w.element.shadowRoot!;
  return {
    trigger: root.querySelector<HTMLButtonElement>('.trigger')!,
    dialog: root.querySelector<HTMLDialogElement>('dialog')!,
    action: (name: string) => root.querySelector<HTMLElement>(`[data-action="${name}"]`),
    role: (id: string) => root.querySelector<HTMLButtonElement>(`[data-role="${id}"]`)!,
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  widget?.destroy();
  widget = undefined;
  document.body.innerHTML = '';
});

describe('loginWidget', () => {
  it('shows Login when no one is logged in, and the email and role when someone is', () => {
    document.body.innerHTML = '<div id="slot"></div>';
    const signedOut = loginWidget({ id: fakeId(), target: '#slot' });
    expect(parts(signedOut).trigger.textContent).toBe('Login');
    expect(document.querySelector('#slot .e9-login-widget')).toBe(signedOut.element);
    signedOut.destroy();

    widget = loginWidget({ id: fakeId(identity()), target: '#slot', roles: ROLES, role: 'vip' });
    const { trigger } = parts(widget);
    expect(trigger.querySelector('.who')?.textContent).toBe('alex@example.com');
    expect(trigger.querySelector('.pill')?.textContent).toBe('VIP');
  });

  it('names Facebook on the login button and sends loginProviders when asked', async () => {
    const id = fakeId();
    widget = loginWidget({ id, mode: 'popup', roles: ROLES, loginProviders: ['google', 'facebook'] });
    const p = parts(widget);
    p.trigger.click();
    expect(p.action('login')?.textContent).toBe('Log in with Google or Facebook');
    p.action('login')!.click();
    await settle();
    expect(id.requestIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ loginProviders: ['google', 'facebook'] }),
    );
  });

  it('logs in from the dialog and keeps it open to pick a role', async () => {
    const id = fakeId();
    const onLogin = vi.fn();
    widget = loginWidget({ id, mode: 'popup', roles: ROLES, onLogin, fields: ['email'], loginLevel: 2 });
    const p = parts(widget);
    p.trigger.click();
    expect(p.dialog.hasAttribute('open')).toBe(true);
    expect(p.dialog.textContent).toContain('asks Delegate for your email address');
    expect(p.action('login')?.textContent).toBe('Log in with Google or email');

    p.action('login')!.click();
    await settle();
    expect(id.requestIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ minLevel: 1, fields: ['email'], loginLevel: 2, mode: 'popup' }),
    );
    expect(onLogin).toHaveBeenCalledWith(expect.objectContaining({ level: 3 }), 'jwt-token');
    expect(p.dialog.hasAttribute('open')).toBe(true);
    expect(p.dialog.textContent).toContain('Choose a role');
  });

  it('closes after login when there is no role to pick', async () => {
    widget = loginWidget({ id: fakeId(), mode: 'popup' });
    const p = parts(widget);
    p.trigger.click();
    p.action('login')!.click();
    await settle();
    expect(p.dialog.hasAttribute('open')).toBe(false);
    expect(p.trigger.textContent).toBe('alex@example.com');
  });

  it('switches email through changeDelegateInfo and reports the new address', async () => {
    const id = fakeId(identity());
    widget = loginWidget({ id, minLevel: 2 });
    const p = parts(widget);
    p.trigger.click();
    p.action('switch-email')!.click();
    await settle();
    expect(id.changeDelegateInfo).toHaveBeenCalledWith(
      expect.objectContaining({ minLevel: 2, mode: 'popup' }),
    );
    expect(p.dialog.querySelector('.status')?.textContent).toContain('now sees work@example.com');
    expect(p.trigger.textContent).toBe('work@example.com');
  });

  it('locks roles the Level does not meet and calls onRoleChange for the rest', async () => {
    const onRoleChange = vi.fn();
    widget = loginWidget({ id: fakeId(identity({ level: 2 })), roles: ROLES, onRoleChange });
    const p = parts(widget);
    p.trigger.click();
    expect(p.role('admin').disabled).toBe(true);
    expect(p.role('admin').textContent).toContain('Needs Level 3');

    p.role('vip').click();
    await settle();
    expect(onRoleChange).toHaveBeenCalledWith('vip', expect.objectContaining({ user: null }));
    expect(p.role('vip').getAttribute('aria-pressed')).toBe('true');
    expect(p.trigger.querySelector('.pill')?.textContent).toBe('VIP');
  });

  it('shows the error and keeps the role when onRoleChange throws', async () => {
    const onError = vi.fn();
    widget = loginWidget({
      id: fakeId(identity()),
      roles: ROLES,
      onError,
      onRoleChange: () => Promise.reject(new Error('Server said no')),
    });
    const p = parts(widget);
    p.trigger.click();
    p.role('vip').click();
    await settle();
    expect(onError).toHaveBeenCalled();
    expect(p.dialog.querySelector('.status.err')?.textContent).toBe('Server said no');
    expect(p.role('vip').getAttribute('aria-pressed')).toBe('false');
  });

  it('logs out of this site only by default', async () => {
    const id = fakeId(identity());
    widget = loginWidget({ id });
    const p = parts(widget);
    p.trigger.click();
    expect(p.action('logout-delegate')).toBeNull();
    p.action('logout')!.click();
    await settle();
    expect(id.logout).toHaveBeenCalledWith({ delegate: false, mode: 'popup' });
  });

  it('runs onLoggedOut after every logout has finished, never before', async () => {
    const id = fakeId(identity());
    let finishLogout: () => void = () => {};
    (id.logout as ReturnType<typeof vi.fn>).mockImplementation(
      () => new Promise<void>((resolve) => (finishLogout = resolve)),
    );
    const onLoggedOut = vi.fn();
    widget = loginWidget({ id, onLoggedOut });
    const p = parts(widget);
    p.trigger.click();
    p.action('logout')!.click();
    await settle();
    expect(onLoggedOut).not.toHaveBeenCalled();
    finishLogout();
    await settle();
    expect(onLoggedOut).toHaveBeenCalledTimes(1);
  });

  it('logs out, asking whether to end the Delegate session too', async () => {
    const id = fakeId(identity());
    const onLogout = vi.fn();
    widget = loginWidget({ id, onLogout, logoutDelegate: 'ask' });
    const p = parts(widget);
    p.trigger.click();
    const box = p.action('logout-delegate') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    p.action('logout')!.click();
    await settle();
    expect(id.logout).toHaveBeenCalledWith({ delegate: true, mode: 'popup' });
    expect(onLogout).toHaveBeenCalled();
    expect(p.trigger.textContent).toBe('Login');
  });

  it('uses the site session user when one is given', async () => {
    const id = fakeId();
    widget = loginWidget({
      id,
      roles: ROLES,
      user: { email: 'member@example.com', role: 'admin', level: 3 },
      onLogin: () => ({ email: 'server@example.com', level: 3, role: null }),
    });
    const p = parts(widget);
    expect(p.trigger.querySelector('.who')?.textContent).toBe('member@example.com');
    expect(p.trigger.querySelector('.pill')?.textContent).toBe('Admin');
    p.trigger.click();
    expect(p.action('logout-delegate')).toBeNull();

    p.action('logout')!.click();
    await settle();
    expect(id.logout).toHaveBeenCalledWith({ delegate: false, mode: 'popup' });
    expect(p.trigger.textContent).toBe('Login');

    p.trigger.click();
    p.action('login')!.click();
    await settle();
    expect(p.trigger.querySelector('.who')?.textContent).toBe('server@example.com');
    expect(p.dialog.textContent).toContain('Choose a role');
  });

  it('drops the Delegate branding and relabels on request', () => {
    widget = loginWidget({
      id: fakeId(),
      mode: 'popup',
      branding: false,
      siteName: 'Solstice Wave',
      labels: { login: 'Sign in', title: 'Welcome to {site}' },
    });
    const p = parts(widget);
    p.trigger.click();
    expect(p.trigger.textContent).toBe('Sign in');
    expect(p.dialog.querySelector('h2')?.textContent).toBe('Welcome to Solstice Wave');
    expect(p.dialog.querySelector('.brand')).toBeNull();
    expect(p.dialog.querySelector('.foot')).toBeNull();
  });

  it('says Logging in… on the button as soon as Login is clicked (redirect mode)', async () => {
    const id = fakeId();
    let finish!: () => void;
    id.requestIdentity.mockImplementation(
      () => new Promise<Identity>((resolve) => (finish = () => resolve(identity()))),
    );
    widget = loginWidget({ id });
    const p = parts(widget);
    expect(p.trigger.textContent).toBe('Login');
    p.trigger.click();
    expect(p.trigger.textContent).toBe('Logging in…');
    expect(p.trigger.disabled).toBe(true);
    expect(p.trigger.getAttribute('aria-busy')).toBe('true');
    expect(widget.element.dataset.state).toBe('logging-in');
    finish();
    await settle();
    expect(p.trigger.getAttribute('aria-busy')).toBe('false');
  });

  it('says Logging in… from the first paint on the return from Delegate, until onLogin answers', async () => {
    history.replaceState(null, '', '/?delegate_token=abc.def.ghi&state=s1');
    try {
      const id = fakeId();
      let answer!: () => void;
      id.handleCallback.mockImplementation(async () => identity());
      const onLogin = vi.fn(
        () =>
          new Promise<{ email: string; level: number }>((resolve) => {
            answer = () => resolve({ email: 'server@example.com', level: 3 });
          }),
      );
      widget = loginWidget({ id, onLogin });
      const p = parts(widget);
      expect(p.trigger.textContent).toBe('Logging in…');
      await settle();
      expect(p.trigger.textContent).toBe('Logging in…');
      answer();
      await settle();
      expect(p.trigger.querySelector('.who')?.textContent).toBe('server@example.com');
      expect(p.trigger.getAttribute('aria-busy')).toBe('false');
    } finally {
      history.replaceState(null, '', '/');
    }
  });

  it('goes back to Login when the return from Delegate is not this browser\'s', async () => {
    history.replaceState(null, '', '/?delegate_token=abc.def.ghi&state=other');
    try {
      const id = fakeId();
      id.handleCallback.mockImplementation(async () => null);
      widget = loginWidget({ id });
      expect(parts(widget).trigger.textContent).toBe('Logging in…');
      await settle();
      expect(parts(widget).trigger.textContent).toBe('Login');
    } finally {
      history.replaceState(null, '', '/');
    }
  });

  it('escapes values from the identity', () => {
    widget = loginWidget({ id: fakeId(identity({ fields: { email: '<img src=x>' } })) });
    expect(parts(widget).trigger.innerHTML).toContain('&lt;img src=x&gt;');
  });
});

describe('loginWidget: sign-in stops (core 1.22.0)', () => {
  const stop = (code: string, details: Record<string, unknown> = {}) =>
    new DelegateIdentityError(code, code, { status: 403, reason: code, ...details });

  /** A client on core's cookie session whose login is refused once with `refusal`. */
  function coreId(refusal: DelegateIdentityError) {
    const id = fakeId();
    const core = {
      session: 'cookie' as const,
      addAddress: vi.fn(async () => ({ ok: true as const })),
      retireAddress: vi.fn(async () => undefined),
    };
    Object.assign(id, { core });
    let refused = false;
    const onLogin = vi.fn(async () => {
      if (!refused) {
        refused = true;
        throw refusal;
      }
      return { email: 'robin@home.example', level: 3 };
    });
    return { id, core, onLogin };
  }

  it('Sign in with a different address opens the share screen with an emailed code', async () => {
    const { id, onLogin } = coreId(stop('login_reassigned'));
    widget = loginWidget({ id, mode: 'popup', onLogin });
    const p = parts(widget);
    p.trigger.click();
    p.action('login')!.click();
    await settle();
    p.action('different-address')!.click();
    await settle();
    expect(id.changeDelegateInfo).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'popup', reason: 'access_denied', loginLevel: 2 }),
    );
    expect(onLogin).toHaveBeenCalledTimes(2);
    expect(p.dialog.hasAttribute('open')).toBe(false);
  });

  it('login_reassigned offers a different account first, which opens the account picker', async () => {
    const { id, onLogin } = coreId(stop('login_reassigned'));
    widget = loginWidget({ id, mode: 'popup', onLogin });
    const p = parts(widget);
    p.trigger.click();
    p.action('login')!.click();
    await settle();
    expect(p.dialog.querySelector('.btn.primary')).toBe(p.action('different-account'));
    expect(p.action('different-account')!.textContent).toBe('Use a different account');
    p.action('different-account')!.click();
    await settle();
    expect(id.changeDelegateInfo).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'popup', reason: 'different_account', loginLevel: 2 }),
    );
    expect(onLogin).toHaveBeenCalledTimes(2);
    expect(p.dialog.hasAttribute('open')).toBe(false);
  });

  it('login_locked and login_reassigned mention the administrator, signed out, with a different address offered', async () => {
    for (const [code, text] of [
      ['login_locked', 'This sign-in is turned off'],
      ['login_reassigned', 'used here before with a different Delegate account'],
    ]) {
      const { id, onLogin } = coreId(stop(code));
      widget = loginWidget({ id, mode: 'popup', onLogin });
      const p = parts(widget);
      p.trigger.click();
      p.action('login')!.click();
      await settle();
      expect(p.dialog.hasAttribute('open')).toBe(true);
      expect(p.dialog.textContent).toContain(text);
      expect(p.action('different-address')?.textContent).toBe('Sign in with a different address');
      expect(p.dialog.textContent).toContain("the site's administrator");
      expect(Boolean(p.action('different-account'))).toBe(code === 'login_reassigned');
      expect(p.trigger.textContent).toBe('Login');
      widget.destroy();
      widget = undefined;
    }
  });

  it('sign_in_off says the site has no sign-in, with no other choice', async () => {
    const { id, onLogin } = coreId(stop('sign_in_off'));
    widget = loginWidget({ id, mode: 'popup', onLogin });
    const p = parts(widget);
    p.trigger.click();
    p.action('login')!.click();
    await settle();
    expect(p.dialog.textContent).toContain('This site does not have sign-in yet');
    expect(p.dialog.textContent).toContain('@engine9/schemas/login');
    expect(p.action('different-address')).toBeNull();
  });

  it('Add a sign-in address, then offer to stop using the old one', async () => {
    const { id, core } = coreId(stop('login_locked'));
    widget = loginWidget({ id, user: { email: 'pat@old.example', level: 3 } });
    const p = parts(widget);
    p.trigger.click();
    p.action('add-address')!.click();
    await settle();
    expect(id.changeDelegateInfo).toHaveBeenCalledWith(expect.objectContaining({ mode: 'popup' }));
    expect(core.addAddress).toHaveBeenCalledTimes(1);
    expect(p.dialog.textContent).toContain('work@example.com now signs you in too.');
    expect(p.action('retire-address')?.textContent).toBe('Stop signing in with pat@old.example');
    p.action('retire-address')!.click();
    await settle();
    expect(core.retireAddress).toHaveBeenCalledWith('pat@old.example');
    expect(p.action('retire-address')).toBeNull();
  });

  /** Signed in as pat@old.example (account `sub`); Delegate's window answers with work@example.com on `site.example:abc`. */
  function switching(sub: string) {
    const { id, core } = coreId(stop('login_locked'));
    const me = vi.fn(async () => ({ personId: 1, domainUnid: sub, email: 'pat@old.example', level: 3 }));
    Object.assign(core, { me });
    const onLogin = vi.fn(async () => ({ email: 'work@example.com', level: 3 }));
    widget = loginWidget({ id, siteName: 'Secrets', user: { email: 'pat@old.example', level: 3 }, onLogin });
    const p = parts(widget);
    p.trigger.click();
    return { id, core, me, onLogin, p };
  }

  it('says who the person still is while the Delegate window is open', async () => {
    const { p } = switching('site.example:abc');
    p.action('switch-email')!.click();
    expect(p.dialog.querySelector('.status')?.textContent).toContain('you are still pat@old.example on Secrets');
    await settle();
  });

  it('Switch email within one Delegate account does not ask', async () => {
    const { p, onLogin } = switching('site.example:abc');
    p.action('switch-email')!.click();
    await settle();
    expect(p.action('keep-access')).toBeNull();
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(p.dialog.textContent).toContain('Secrets now sees work@example.com.');
  });

  it('Switch email to another Delegate account asks first, and can keep the access', async () => {
    const { p, core, onLogin } = switching('site.example:other');
    p.action('switch-email')!.click();
    await settle();
    expect(onLogin).not.toHaveBeenCalled();
    expect(p.dialog.querySelector('h2')?.textContent).toBe('Switch to work@example.com?');
    expect(p.dialog.textContent).toContain('without the access pat@old.example has');
    p.action('keep-access')!.click();
    await settle();
    expect(core.addAddress).toHaveBeenCalledTimes(1);
    expect(onLogin).not.toHaveBeenCalled();
    expect(p.dialog.textContent).toContain('work@example.com now signs you in too. You are still signed in as pat@old.example');

    // Added now, so switching to it loses nothing.
    p.action('switch-email')!.click();
    await settle();
    expect(p.action('keep-access')).toBeNull();
    expect(onLogin).toHaveBeenCalledTimes(1);
  });

  it('Switch anyway signs in as the other account; Stay changes nothing', async () => {
    const { p, core, onLogin } = switching('site.example:other');
    p.action('switch-email')!.click();
    await settle();
    p.action('stay')!.click();
    expect(onLogin).not.toHaveBeenCalled();
    expect(p.trigger.textContent).toBe('pat@old.example');
    expect(p.action('switch-email')).not.toBeNull();

    p.action('switch-email')!.click();
    await settle();
    p.action('switch-anyway')!.click();
    await settle();
    expect(core.addAddress).not.toHaveBeenCalled();
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(p.trigger.textContent).toBe('work@example.com');
  });

  it('offers no address section without core\'s cookie session', () => {
    widget = loginWidget({ id: fakeId(identity()) });
    const p = parts(widget);
    p.trigger.click();
    expect(p.action('add-address')).toBeNull();
  });
});

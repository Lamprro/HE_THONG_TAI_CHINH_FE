import { apiMessage } from '../../../shared/apiMessages';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiBase } from './api';
import { useDialog } from './dialog';
import { validateWatchlistResponse } from './watchlist';

const USER_TOKEN_KEY = 'financial-user.auth-token.v1';
const MERGE_PENDING_KEY = 'financial-user.watchlist-merge-pending.v1';

export type UserProfile = {
  authenticated: boolean;
  username: string;
  email: string | null;
  authorities: string[];
};

type AuthContextValue = {
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  mergeBusy: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, email?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearSession: (expectedToken?: string) => void;
  isCurrentSession: (expectedToken: string | null) => boolean;
  openAuth: (tab?: 'login' | 'register') => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredToken(): string | null {
  try {
    const raw = localStorage.getItem(USER_TOKEN_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(USER_TOKEN_KEY, token);
    else localStorage.removeItem(USER_TOKEN_KEY);
  } catch {
    // Ignore storage restriction errors.
  }
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json() as { message?: string };
    return apiMessage(data, response.status, fallback);
  } catch {
    // Ignore invalid JSON body.
  }
  return fallback;
}

/** Credentials never follow redirects, and a stalled response cannot hold the UI indefinitely. */
export async function accountFetch(path: string, init: RequestInit = {}) {
  const origin = new URL(apiBase).origin;
  const headers = new Headers(init.headers);
  if (/\.(ngrok-free\.dev|ngrok-free\.app)$/.test(new URL(origin).hostname)) headers.set('ngrok-skip-browser-warning', 'true');
  const timeout = AbortSignal.timeout(30_000);
  try {
    return await fetch(origin + path, { ...init, headers, redirect: 'error', cache: 'no-store',
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error(timeout.aborted ? 'Hết thời gian chờ máy chủ. Kiểm tra lại trạng thái trước khi thử lại.' : 'Không kết nối được máy chủ hoặc phản hồi chuyển hướng không hợp lệ.');
  }
}

class SessionError extends Error {
  constructor(message: string, readonly invalid: boolean) { super(message); }
}
function validProfile(value: unknown): value is UserProfile {
  const p = value as UserProfile | undefined;
  return p?.authenticated === true && typeof p.username === 'string' && !!p.username && Array.isArray(p.authorities);
}
function pendingMerge(username: string) {
  try { return localStorage.getItem(MERGE_PENDING_KEY) === username; } catch { return false; }
}
function markMerge(username: string | null) {
  try { if (username) localStorage.setItem(MERGE_PENDING_KEY, username); else localStorage.removeItem(MERGE_PENDING_KEY); } catch { /* Storage may be unavailable. */ }
}

export function UserAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readStoredToken);
  const active = useRef(token);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(token));
  const [verificationError, setVerificationError] = useState('');
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const [mergeError, setMergeError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [expired, setExpired] = useState(false);
  const [mergeBusy, setMergeBusy] = useState(false);
  const mergeLock = useRef(false);
  const [modalTab, setModalTab] = useState<'login' | 'register' | null>(null);
  const queryClient = useQueryClient();

  const clearSession = (expectedToken?: string) => {
    if (expectedToken && active.current !== expectedToken) return;
    active.current = null;
    writeStoredToken(null);
    markMerge(null);
    setToken(null);
    setUser(null);
    setVerificationError('');
    setMergeError('');
    void queryClient.cancelQueries({ queryKey: ['watchlist'] });
    queryClient.removeQueries({ queryKey: ['watchlist'] });
  };

  /** The server rejected the token: say so instead of silently turning into a guest. */
  const expireSession = (expectedToken?: string) => {
    if (expectedToken && active.current !== expectedToken) return;
    clearSession();
    setExpired(true);
  };

  const loadMe = async (activeToken: string, signal?: AbortSignal): Promise<UserProfile> => {
    const res = await accountFetch('/api/auth/me', {
      method: 'GET', credentials: 'omit', signal,
      headers: { Accept: 'application/json', Authorization: `Bearer ${activeToken}` },
    });
    if (!res.ok) throw new SessionError(await parseErrorMessage(res, 'Không thể xác minh phiên.'),
      res.status === 401 || res.status === 403);
    const profile: unknown = await res.json();
    if (!validProfile(profile)) throw new SessionError('Phản hồi phiên không hợp lệ.', false);
    return profile;
  };

  useEffect(() => {
    if (!token || user) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    setVerificationError('');
    loadMe(token, controller.signal)
      .then(profile => {
        if (controller.signal.aborted || active.current !== token) return;
        setUser(profile);
        if (pendingMerge(profile.username)) setMergeError('Chưa xác nhận đồng bộ danh sách khách. Thử lại để kiểm tra và hợp nhất.');
      })
      .catch(error => {
        if (controller.signal.aborted || active.current !== token) return;
        if (error instanceof SessionError && error.invalid) expireSession();
        else setVerificationError('Chưa xác minh được phiên. Thử lại khi kết nối ổn định hoặc đăng xuất.');
      })
      .finally(() => { if (!controller.signal.aborted && active.current === token) setLoading(false); });
    return () => controller.abort();
  }, [token, user, verificationAttempt]);

  const mergeGuest = async (activeToken: string, profile: UserProfile) => {
    if (mergeLock.current || active.current !== activeToken) return;
    mergeLock.current = true;
    setMergeBusy(true);
    setMergeError('');
    markMerge(profile.username);
    try {
      const response = await accountFetch('/api/v1/watchlist/merge', {
        method: 'POST', credentials: 'include',
        headers: { Accept: 'application/json', Authorization: `Bearer ${activeToken}` },
      });
      if (!response.ok) {
        if (response.status === 401) expireSession(activeToken);
        throw new Error(await parseErrorMessage(response, 'Chưa xác nhận đồng bộ danh sách khách. Thử lại để kiểm tra và hợp nhất.'));
      }
      validateWatchlistResponse(await response.json(), 'ACCOUNT');
      if (active.current === activeToken) markMerge(null);
    } catch (error) {
      if (active.current === activeToken) setMergeError(error instanceof Error ? error.message : 'Chưa xác nhận đồng bộ danh sách khách. Thử lại để kiểm tra và hợp nhất.');
    } finally {
      mergeLock.current = false;
      setMergeBusy(false);
      if (active.current === activeToken) void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    }
  };

  const finishAuth = async (accessToken: string, profile?: UserProfile) => {
    const current = validProfile(profile) ? profile : await loadMe(accessToken);
    active.current = accessToken;
    setUser(current);
    writeStoredToken(accessToken);
    setToken(accessToken);
    setVerificationError('');
    setLogoutError('');
    setExpired(false);
    setModalTab(null);
    await mergeGuest(accessToken, current);
  };
  const login = async (username: string, password: string) => {
    const res = await accountFetch('/api/auth/login', {
      method: 'POST',
      credentials: 'omit',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password }),
    });
    if (!res.ok) {
      throw new Error(res.status === 401
        ? 'Tên đăng nhập hoặc mật khẩu không đúng.'
        : await parseErrorMessage(res, 'Không thể đăng nhập.'));
    }
    const data = await res.json() as { accessToken?: string; user?: UserProfile };
    if (!data.accessToken) throw new Error('Backend chưa cấp phiên đăng nhập.');
    await finishAuth(data.accessToken, data.user);
  };

  const register = async (username: string, password: string, email?: string) => {
    const payload: Record<string, string> = { username: username.trim(), password };
    if (email && email.trim()) payload.email = email.trim();
    const res = await accountFetch('/api/auth/register', {
      method: 'POST',
      credentials: 'omit',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Không thể đăng ký tài khoản.'));
    }
    const data = await res.json() as { accessToken?: string; user?: UserProfile };
    if (!data.accessToken) throw new Error('Backend chưa cấp phiên đăng nhập.');
    await finishAuth(data.accessToken, data.user);
  };

  const logout = async () => {
    const activeToken = token;
    clearSession();
    if (activeToken) {
      try {
        const response = await accountFetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'omit',
          headers: { Accept: 'application/json', Authorization: `Bearer ${activeToken}` },
        });
        if (!response.ok && response.status !== 401) throw new Error('Logout not confirmed');
      } catch {
        if (!active.current) setLogoutError('Đã đăng xuất trên trình duyệt, nhưng máy chủ chưa xác nhận thu hồi phiên.');
      }
    }
  };

  return (
    <AuthContext.Provider value={{
      token,
      user,
      loading,
      mergeBusy,
      login,
      register,
      logout,
      clearSession: expireSession,
      isCurrentSession: expectedToken => active.current === expectedToken,
      openAuth: (tab = 'login') => { if (!active.current && !mergeLock.current) setModalTab(tab); },
    }}>
      {children}
      {(verificationError || mergeError || mergeBusy || logoutError || expired) && <aside className="account-notice" role="status">
        {verificationError && <><span>{verificationError}</span><button disabled={loading} onClick={() => setVerificationAttempt(n => n + 1)}>Thử xác minh lại</button><button onClick={() => void logout()}>Đăng xuất</button></>}
        {expired && <><span>Phiên đăng nhập không còn hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.</span><button onClick={() => { setExpired(false); setModalTab('login'); }}>Đăng nhập lại</button><button onClick={() => setExpired(false)}>Đóng</button></>}
        {logoutError && <><span>{logoutError}</span><button onClick={() => setLogoutError('')}>Đóng</button></>}
        {mergeBusy && <span>Đang đồng bộ danh sách khách.</span>}
        {mergeError && <><span>{mergeError}</span><button disabled={mergeBusy || !user} onClick={() => { if (token && user) void mergeGuest(token, user); }}>Thử đồng bộ lại</button></>}
      </aside>}
      {modalTab && (
        <AuthModal
          initialTab={modalTab}
          onClose={() => setModalTab(null)}
          onLogin={login}
          onRegister={register}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useUserAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useUserAuth must be used inside UserAuthProvider');
  return ctx;
}

function AuthModal({
  initialTab,
  onClose,
  onLogin,
  onRegister,
}: {
  initialTab: 'login' | 'register';
  onClose: () => void;
  onLogin: (u: string, p: string) => Promise<void>;
  onRegister: (u: string, p: string, e?: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // State updates after the next render; the ref also stops a second submit in the same tick.
  const sending = useRef(false);
  const dialog = useDialog(onClose);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setError('');
    setBusy(true);
    try {
      if (tab === 'login') await onLogin(username, password);
      else await onRegister(username, password, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="auth-backdrop">
      <div {...dialog} className="auth-modal" role="dialog" aria-modal="true" aria-label={tab === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}>
        <div className="auth-modal-head">
          <div className="auth-tabs">
            <button type="button" className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setError(''); }}>Đăng nhập</button>
            <button type="button" className={tab === 'register' ? 'active' : ''} onClick={() => { setTab('register'); setError(''); }}>Đăng ký</button>
          </div>
          <button type="button" className="auth-close" aria-label="Đóng" onClick={onClose}>×</button>
        </div>
        <p className="auth-hint">Không bắt buộc. Đăng nhập để lưu danh sách theo dõi vĩnh viễn vào tài khoản; nếu không, hệ thống lưu tạm 7 ngày theo phiên trình duyệt.</p>
        <form onSubmit={submit} className="auth-form">
          <label>
            Tên đăng nhập
            <input
              required
              minLength={3}
              maxLength={100}
              pattern="[a-zA-Z0-9._-]+"
              title="Chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
            />
          </label>
          {tab === 'register' && (
            <label>
              Email (tuỳ chọn)
              <input
                type="email"
                maxLength={255}
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
              />
            </label>
          )}
          <label>
            Mật khẩu
            <input
              type="password"
              required
              minLength={tab === 'register' ? 6 : 1}
              maxLength={72}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <p className="inline-alert" role="alert">{error}</p>}
          <div className="auth-actions">
            <button type="button" onClick={onClose}>Để sau</button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Đang xử lý…' : tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


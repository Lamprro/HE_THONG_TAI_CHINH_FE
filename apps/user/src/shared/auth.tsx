import { apiMessage } from '../../../shared/apiMessages';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiBase } from './api';

const USER_TOKEN_KEY = 'financial-user.auth-token.v1';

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
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, email?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearSession: () => void;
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

export function UserAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readStoredToken);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(readStoredToken()));
  const [modalTab, setModalTab] = useState<'login' | 'register' | null>(null);
  const queryClient = useQueryClient();

  const clearSession = () => {
    writeStoredToken(null);
    setToken(null);
    setUser(null);
    void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
  };

  const loadMe = async (activeToken: string): Promise<UserProfile> => {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/auth/me`, {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json', Authorization: `Bearer ${activeToken}` },
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Phiên đăng nhập không hợp lệ.'));
    }
    return await res.json() as UserProfile;
  };

  useEffect(() => {
    if (!token || user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadMe(token)
      .then(profile => {
        if (!cancelled) setUser(profile);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, user]);

  const finishAuth = async (accessToken: string, profile?: UserProfile) => {
    const current = profile ?? await loadMe(accessToken);
    setUser(current);
    writeStoredToken(accessToken);
    setToken(accessToken);
    try {
      await fetch(`${apiBase.replace(/\/$/, '')}/api/v1/watchlist/merge`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      // Merging guest watchlist is best-effort.
    }
    await queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    setModalTab(null);
  };

  const login = async (username: string, password: string) => {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/auth/login`, {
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
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/auth/register`, {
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
        await fetch(`${apiBase.replace(/\/$/, '')}/api/auth/logout`, {
          method: 'POST',
          credentials: 'omit',
          headers: { Accept: 'application/json', Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore network errors on logout after clearing local session.
      }
    }
  };

  return (
    <AuthContext.Provider value={{
      token,
      user,
      loading,
      login,
      register,
      logout,
      clearSession,
      openAuth: (tab = 'login') => setModalTab(tab),
    }}>
      {children}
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

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (tab === 'login') await onLogin(username, password);
      else await onRegister(username, password, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-backdrop" role="dialog" aria-modal="true" aria-label={tab === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}>
      <div className="auth-modal">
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

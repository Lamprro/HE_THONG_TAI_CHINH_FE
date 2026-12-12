export type AdminLogin = {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user?: AdminSession;
};

export type AdminSession = {
  authenticated: boolean;
  username: string;
  email: string | null;
  authorities: string[];
};

export type AdminScheduler = { enabled: boolean; intervalMs?: number };

export type AdminRuntime = {
  database: 'UP' | 'DOWN';
  timezone: string;
  schedulers: Record<string, AdminScheduler>;
  adminWorkers: { commandsEnabled: boolean };
};

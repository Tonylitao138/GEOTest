const API_BASE = '/api/v1';

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  const rt = localStorage.getItem('refreshToken');
  if (!rt) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const text = await res.text();
    let json: { success?: boolean; data?: { accessToken?: string; refreshToken?: string; user?: unknown } };
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      return false;
    }
    if (json.success && json.data?.accessToken && json.data?.refreshToken) {
      localStorage.setItem('accessToken', json.data.accessToken);
      localStorage.setItem('refreshToken', json.data.refreshToken);
      if (json.data.user) localStorage.setItem('user', JSON.stringify(json.data.user));
      return true;
    }
  } catch {}
  return false;
}

export async function apiFetch<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, headers: extraHeaders = {} } = opts;

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (token) {
    reqHeaders['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: reqHeaders,
    cache: 'no-store',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await res.text();
  let json: { success?: boolean; data?: unknown; error?: { code?: string; message?: string } };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError('INVALID_JSON', res.status >= 500 ? '服务暂时异常，请稍后重试' : '响应格式错误', res.status);
  }

  if (!json.success) {
    if ((json.error?.code === '2002' || json.error?.code === '2003' || res.status === 401) && token) {
      if (!isRefreshing) {
        isRefreshing = true;
        refreshPromise = tryRefreshToken().finally(() => { isRefreshing = false; });
      }
      const ok = await refreshPromise;
      if (ok) {
        return apiFetch<T>(path, { method, body });
      }
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      window.location.href = '/login';
      throw new ApiError('AUTH_REDIRECT', '登录已过期，请重新登录', 401);
    }
    throw new ApiError(json.error?.code || 'UNKNOWN', json.error?.message || '请求失败', res.status);
  }

  return json.data as T;
}

export function getAuthHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

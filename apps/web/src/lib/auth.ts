import { apiFetch } from './api';

interface AuthUser {
  id: string;
  phone: string | null;
  email: string | null;
  role: string;
  planType: string;
  companyId: string | null;
  referralCode: string | null;
}

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}

export async function getCaptchaToken(): Promise<string> {
  const data = await apiFetch<{ token: string }>('/auth/captcha-token');
  return data.token;
}

export async function sendSmsCode(phone: string, captchaToken: string, type: 'register' | 'login') {
  return apiFetch<{ message: string }>('/auth/send-code', {
    method: 'POST',
    body: { phone, captchaToken, type },
  });
}

export async function verifySmsCode(phone: string, code: string, type: 'register' | 'login', referralCode?: string) {
  const data = await apiFetch<AuthResponse>('/auth/verify', {
    method: 'POST',
    body: { phone, code, type, ...(referralCode ? { referralCode } : {}) },
  });

  localStorage.setItem('accessToken', data.accessToken);
  localStorage.setItem('refreshToken', data.refreshToken);
  localStorage.setItem('user', JSON.stringify(data.user));

  return data;
}

export async function passwordLogin(email: string, password: string) {
  const data = await apiFetch<AuthResponse>('/auth/password-login', {
    method: 'POST',
    body: { email, password },
  });

  localStorage.setItem('accessToken', data.accessToken);
  localStorage.setItem('refreshToken', data.refreshToken);
  localStorage.setItem('user', JSON.stringify(data.user));

  return data;
}

export async function refreshTokens(): Promise<AuthUser | null> {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return null;
  try {
    const data = await apiFetch<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(data.user));
    return data.user;
  } catch {
    return null;
  }
}

export function getUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('user');
  return raw ? JSON.parse(raw) : null;
}

export function logout() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  window.location.href = '/login';
}

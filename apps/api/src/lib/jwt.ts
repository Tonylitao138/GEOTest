import { sign, verify } from 'hono/jwt';
import type { UserRole, PlanType } from '@prisma/client';

export interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  planType: PlanType;
  companyId: string | null;
  parentId: string | null;
}

const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? (() => { throw new Error('JWT_SECRET 未设置，生产环境不允许使用默认值'); })() : 'dev-secret');
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (process.env.NODE_ENV === 'production' ? (() => { throw new Error('JWT_REFRESH_SECRET 未设置，生产环境不允许使用默认值'); })() : 'dev-refresh-secret');

export async function createAccessToken(payload: TokenPayload): Promise<string> {
  return sign(
    { ...payload, exp: Math.floor(Date.now() / 1000) + 3600 },
    JWT_SECRET
  );
}

export async function createRefreshToken(payload: TokenPayload): Promise<string> {
  return sign(
    { ...payload, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 },
    JWT_REFRESH_SECRET
  );
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  const decoded = await verify(token, JWT_SECRET, 'HS256');
  return decoded as unknown as TokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<TokenPayload> {
  const decoded = await verify(token, JWT_REFRESH_SECRET, 'HS256');
  return decoded as unknown as TokenPayload;
}

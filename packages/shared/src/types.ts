export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: PaginationMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export type UserRole = 'OWNER' | 'OPERATOR' | 'VIEWER';
export type UserStatus = 'ACTIVE' | 'INVITED' | 'DISABLED';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface UserInfo {
  id: string;
  email: string;
  role: UserRole;
  companyId: string | null;
}

export type ContentAngle = 'problem_solving' | 'comparison' | 'case_study' | 'data_insight';
export type LLMProvider = 'doubao' | 'deepseek' | 'qwen';
export type Platform = 'zhihu' | 'sohu' | 'baijiahao' | 'xiaohongshu' | 'wechat';

export type PlanType = 'FREE' | 'REFERRAL' | 'YEARLY_STARTER' | 'YEARLY_PRO' | 'YEARLY_ULTIMATE' | 'SPECIAL';

export interface PlanQuota {
  articlesPerMonth: number;
  distillsPerMonth: number;
  publishesPerMonth: number;
  storageMB: number;
  maxSubAccounts: number;
  citationMonitor: boolean;
  advancedCitation: boolean;
}

export interface PlanConfig {
  type: PlanType;
  name: string;
  priceCentsMonthly: number;
  priceCentsYearly: number;
  billingCycle: 'none' | 'once' | 'yearly';
  quota: PlanQuota;
  isLifetime?: boolean;
}

export interface BoosterPack {
  id: string;
  name: string;
  priceCents: number;
  articles: number;
  distills: number;
  publishes: number;
  tag?: string;
}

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

export type UserRole = 'OWNER' | 'OPERATOR';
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

export type PlanType = 'FREE' | 'REFERRAL' | 'SPECIAL' | 'BASIC' | 'PRO' | 'ULTIMATE';

export interface PlanQuota {
  articlesPerMonth: number;
  distillsPerMonth: number;
  publishesPerMonth: number;
  storageMB: number;
  maxSubAccounts: number;
  citationMonitor: boolean;
  advancedCitation: boolean;
  // 新增字段
  freeOperatorSeats?: number;
  batchGenerateMax?: number;
  aiWriting?: boolean;
  multiLanguage?: boolean;
  customTemplates?: boolean;
  apiAccess?: boolean;
  prioritySupport?: boolean;
  customDomain?: boolean;
  pipeline?: boolean;
  customLlm?: boolean;
  whiteLabel?: boolean;
  seatPriceCents?: number;
}

export interface PlanConfig {
  type: PlanType;
  name: string;
  displayNameZh: string;
  priceCentsMonthly: number;
  priceCentsYearly: number;
  billingCycle: 'none' | 'once' | 'monthly' | 'yearly';
  quota: PlanQuota;
  isLifetime?: boolean;
  tag?: string;
  recommended?: boolean;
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

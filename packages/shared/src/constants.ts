export const AUTH = {
  ACCESS_TOKEN_EXPIRES: '1h',
  REFRESH_TOKEN_EXPIRES: '7d',
  VERIFICATION_CODE_EXPIRES_MIN: 10,
  MAX_LOGIN_ATTEMPTS: 5,
  LOCK_DURATION_MIN: 30,
};

export const CONTENT = {
  MIN_WORD_COUNT: 800,
  MAX_WORD_COUNT: 1500,
  OPTIMAL_PARAGRAPH_WORDS_MIN: 134,
  OPTIMAL_PARAGRAPH_WORDS_MAX: 167,
  MIN_AUTHORITY_SOURCES: 3,
  QUALITY_PASS_SCORE: 80,
  ORIGINALITY_MIN: 80,
};

export const MONITOR = {
  CITATION_CHECK_INTERVAL_HOURS: 6,
  INDEXING_VERIFY_HOURS: [24, 48, 72],
};

export const BILLING = {
  COST_TOPIC_GENERATE: 100,
  COST_CONTENT_GENERATE: 200,
  COST_PUBLISH: 50,
  COST_MONITOR_PER_QUERY: 10,
};

import type { PlanConfig, PlanType, BoosterPack } from './types';

export const BOOSTER_PACKS: BoosterPack[] = [
  { id: 'boost_s',  name: '小加油包', priceCents: 4900,  articles: 30,  distills: 15, publishes: 30 },
  { id: 'boost_m',  name: '中加油包', priceCents: 9900,  articles: 80,  distills: 40, publishes: 80,  tag: '热销' },
  { id: 'boost_l',  name: '大加油包', priceCents: 18900, articles: 200, distills: 100, publishes: 200, tag: '超值' },
];

export const PLANS: Record<Exclude<PlanType, 'SPECIAL'>, PlanConfig> = {
  FREE: {
    type: 'FREE',
    name: '免费版',
    priceCentsMonthly: 0,
    priceCentsYearly: 0,
    billingCycle: 'none',
    quota: {
      articlesPerMonth: 0,
      distillsPerMonth: 1,
      publishesPerMonth: 0,
      storageMB: 0,
      maxSubAccounts: 0,
      citationMonitor: false,
      advancedCitation: false,
    },
  },
  REFERRAL: {
    type: 'REFERRAL',
    name: '好友推荐版',
    priceCentsMonthly: 0,
    priceCentsYearly: 0,
    billingCycle: 'once',
    isLifetime: true,
    quota: {
      articlesPerMonth: 3,
      distillsPerMonth: 3,
      publishesPerMonth: 3,
      storageMB: 10,
      maxSubAccounts: 0,
      citationMonitor: false,
      advancedCitation: false,
    },
  },
  YEARLY_STARTER: {
    type: 'YEARLY_STARTER',
    name: '年付初级版',
    priceCentsMonthly: 29900,
    priceCentsYearly: 298800,
    billingCycle: 'yearly',
    quota: {
      articlesPerMonth: 100,
      distillsPerMonth: 50,
      publishesPerMonth: 100,
      storageMB: 500,
      maxSubAccounts: 3,
      citationMonitor: true,
      advancedCitation: false,
    },
  },
  YEARLY_PRO: {
    type: 'YEARLY_PRO',
    name: '年付中级版',
    priceCentsMonthly: 59900,
    priceCentsYearly: 598800,
    billingCycle: 'yearly',
    quota: {
      articlesPerMonth: 300,
      distillsPerMonth: 150,
      publishesPerMonth: 300,
      storageMB: 2048,
      maxSubAccounts: 5,
      citationMonitor: true,
      advancedCitation: true,
    },
  },
  YEARLY_ULTIMATE: {
    type: 'YEARLY_ULTIMATE',
    name: '年付高级版',
    priceCentsMonthly: 99900,
    priceCentsYearly: 998800,
    billingCycle: 'yearly',
    quota: {
      articlesPerMonth: 500,
      distillsPerMonth: 300,
      publishesPerMonth: 500,
      storageMB: 5120,
      maxSubAccounts: 10,
      citationMonitor: true,
      advancedCitation: true,
    },
  },
};

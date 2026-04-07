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
  CITATION_CHECK_INTERVAL_HOURS: {
    FREE: 0,
    REFERRAL: 0,
    BASIC: 24,
    PRO: 6,
    ULTIMATE: 2,
    SPECIAL: 2,
  } as Record<string, number>,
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

// ===== V2 功能权益 =====

export enum FeatureFlag {
  // V1 现有
  KEYWORD_DISTILL        = 'keyword_distill',
  QUALITY_CHECK          = 'quality_check',
  CITATION_MONITOR       = 'citation_monitor',
  CITATION_ADVANCED      = 'citation_advanced',
  INDEXING_VERIFY        = 'indexing_verify',
  PIPELINE               = 'pipeline',
  BATCH_GENERATE         = 'batch_generate',
  CUSTOM_LLM             = 'custom_llm',
  API_ACCESS             = 'api_access',

  // V2 新增
  GEO_SCORE_BASIC        = 'geo_score_basic',        // 总分+等级（BASIC及以上）
  GEO_SCORE_DETAIL       = 'geo_score_detail',       // 扣分项明细（PRO及以上）
  GEO_ANALYZE_URL_TEXT   = 'geo_analyze_url_text',   // URL/文本分析（PRO及以上）
  CITATION_STRENGTH      = 'citation_strength',      // 引用强/中/弱分级（BASIC及以上）
  CITATION_UNIFIED_VIEW  = 'citation_unified_view',  // 一体化看板（PRO及以上）
  CITATION_ATTRIBUTION   = 'citation_attribution',   // 效果归因时间轴（PRO及以上）
  CITATION_REMIND_72H    = 'citation_remind_72h',    // 72h提醒（PRO及以上）
  CITATION_AUTO_72H      = 'citation_auto_72h',      // 72h自动（仅ULTIMATE）
}

export const PLAN_FEATURES: Record<string, FeatureFlag[]> = {
  FREE: [
    FeatureFlag.QUALITY_CHECK,
  ],
  REFERRAL: [
    FeatureFlag.QUALITY_CHECK,
  ],
  BASIC: [
    FeatureFlag.QUALITY_CHECK,
    FeatureFlag.KEYWORD_DISTILL,
    FeatureFlag.CITATION_MONITOR,
    FeatureFlag.INDEXING_VERIFY,
    FeatureFlag.PIPELINE,
    FeatureFlag.BATCH_GENERATE,
    FeatureFlag.GEO_SCORE_BASIC,
    FeatureFlag.CITATION_STRENGTH,
  ],
  PRO: [
    FeatureFlag.QUALITY_CHECK,
    FeatureFlag.KEYWORD_DISTILL,
    FeatureFlag.CITATION_MONITOR,
    FeatureFlag.INDEXING_VERIFY,
    FeatureFlag.PIPELINE,
    FeatureFlag.BATCH_GENERATE,
    FeatureFlag.CITATION_ADVANCED,
    FeatureFlag.CUSTOM_LLM,
    FeatureFlag.GEO_SCORE_BASIC,
    FeatureFlag.GEO_SCORE_DETAIL,
    FeatureFlag.GEO_ANALYZE_URL_TEXT,
    FeatureFlag.CITATION_STRENGTH,
    FeatureFlag.CITATION_UNIFIED_VIEW,
    FeatureFlag.CITATION_ATTRIBUTION,
    FeatureFlag.CITATION_REMIND_72H,
  ],
  ULTIMATE: [
    FeatureFlag.QUALITY_CHECK,
    FeatureFlag.KEYWORD_DISTILL,
    FeatureFlag.CITATION_MONITOR,
    FeatureFlag.INDEXING_VERIFY,
    FeatureFlag.PIPELINE,
    FeatureFlag.BATCH_GENERATE,
    FeatureFlag.CITATION_ADVANCED,
    FeatureFlag.CUSTOM_LLM,
    FeatureFlag.GEO_SCORE_BASIC,
    FeatureFlag.GEO_SCORE_DETAIL,
    FeatureFlag.GEO_ANALYZE_URL_TEXT,
    FeatureFlag.CITATION_STRENGTH,
    FeatureFlag.CITATION_UNIFIED_VIEW,
    FeatureFlag.CITATION_ATTRIBUTION,
    FeatureFlag.CITATION_REMIND_72H,
    FeatureFlag.CITATION_AUTO_72H,
    FeatureFlag.API_ACCESS,
  ],
};

// SPECIAL 套餐默认同 ULTIMATE
PLAN_FEATURES['SPECIAL'] = PLAN_FEATURES['ULTIMATE'];

export function hasFeature(planType: string, flag: FeatureFlag): boolean {
  const features = PLAN_FEATURES[planType] ?? PLAN_FEATURES['FREE'];
  return features.includes(flag);
}

export const PLANS: Record<Exclude<PlanType, 'SPECIAL'>, PlanConfig> = {
  FREE: {
    type: 'FREE',
    name: '免费版',
    displayNameZh: '免费版',
    priceCentsMonthly: 0,
    priceCentsYearly: 0,
    billingCycle: 'none',
    quota: {
      articlesPerMonth: 2,
      distillsPerMonth: 1,
      publishesPerMonth: 2,
      storageMB: 100,
      maxSubAccounts: 0,
      citationMonitor: false,
      advancedCitation: false,
      freeOperatorSeats: 0,
      batchGenerateMax: 0,
      aiWriting: false,
      pipeline: false,
      customLlm: false,
      apiAccess: false,
      whiteLabel: false,
      seatPriceCents: 0,
    },
  },
  REFERRAL: {
    type: 'REFERRAL',
    name: '好友推荐版',
    displayNameZh: '好友推荐版',
    priceCentsMonthly: 0,
    priceCentsYearly: 0,
    billingCycle: 'once',
    isLifetime: true,
    quota: {
      articlesPerMonth: 3,
      distillsPerMonth: 3,
      publishesPerMonth: 3,
      storageMB: 50,
      maxSubAccounts: 0,
      citationMonitor: false,
      advancedCitation: false,
      freeOperatorSeats: 0,
      batchGenerateMax: 0,
      aiWriting: false,
      pipeline: false,
      seatPriceCents: 0,
    },
  },
  BASIC: {
    type: 'BASIC',
    name: '基础版',
    displayNameZh: '基础版',
    priceCentsMonthly: 39900,
    priceCentsYearly: 358800, // ¥299/月 × 12 = ¥3588/年
    billingCycle: 'monthly',
    recommended: true,
    tag: '小微企业首选',
    quota: {
      articlesPerMonth: 20,
      distillsPerMonth: 10,
      publishesPerMonth: 60,
      storageMB: 500,
      maxSubAccounts: 1,
      citationMonitor: true,
      advancedCitation: false,
      freeOperatorSeats: 1,
      batchGenerateMax: 5,
      aiWriting: true,
      pipeline: true,
      customLlm: false,
      apiAccess: false,
      whiteLabel: false,
      seatPriceCents: 12000,
    },
  },
  PRO: {
    type: 'PRO',
    name: '专业版',
    displayNameZh: '专业版',
    priceCentsMonthly: 99900,
    priceCentsYearly: 958800, // ¥799/月 × 12 = ¥9588/年
    billingCycle: 'monthly',
    tag: '成长型企业',
    quota: {
      articlesPerMonth: 60,
      distillsPerMonth: 30,
      publishesPerMonth: 180,
      storageMB: 2048,
      maxSubAccounts: 3,
      citationMonitor: true,
      advancedCitation: true,
      freeOperatorSeats: 3,
      batchGenerateMax: 20,
      aiWriting: true,
      pipeline: true,
      customLlm: true,
      apiAccess: false,
      whiteLabel: false,
      seatPriceCents: 10000,
    },
  },
  ULTIMATE: {
    type: 'ULTIMATE',
    name: '旗舰版',
    displayNameZh: '旗舰版',
    priceCentsMonthly: 299900,
    priceCentsYearly: 2998800, // ¥2499/月 × 12 = ¥29988/年
    billingCycle: 'monthly',
    tag: '大客户/代理商',
    quota: {
      articlesPerMonth: 300,
      distillsPerMonth: 150,
      publishesPerMonth: 900,
      storageMB: 10240,
      maxSubAccounts: 10,
      citationMonitor: true,
      advancedCitation: true,
      freeOperatorSeats: 10,
      batchGenerateMax: 999,
      aiWriting: true,
      pipeline: true,
      customLlm: true,
      apiAccess: true,
      whiteLabel: true,
      seatPriceCents: 8000,
    },
  },
};

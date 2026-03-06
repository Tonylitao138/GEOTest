export const ErrorCodes = {
  INTERNAL_ERROR: { code: '1000', status: 500, message: '服务内部错误' },
  INVALID_PARAMS: { code: '1001', status: 400, message: '请求参数无效' },
  NOT_FOUND: { code: '1002', status: 404, message: '资源不存在' },
  RATE_LIMITED: { code: '1003', status: 429, message: '请求频率超限' },
  SERVICE_UNAVAILABLE: { code: '1004', status: 503, message: '服务暂时不可用' },

  AUTH_CODE_INVALID: { code: '2001', status: 401, message: '验证码无效或已过期' },
  AUTH_TOKEN_EXPIRED: { code: '2002', status: 401, message: 'Token 已过期' },
  AUTH_TOKEN_INVALID: { code: '2003', status: 401, message: 'Token 无效' },
  AUTH_ACCOUNT_LOCKED: { code: '2004', status: 403, message: '账户已锁定' },
  AUTH_PERMISSION_DENIED: { code: '2005', status: 403, message: '无操作权限' },
  AUTH_EMAIL_EXISTS: { code: '2006', status: 409, message: '邮箱已注册' },

  COMPANY_NOT_CONFIGURED: { code: '3001', status: 400, message: '未配置企业信息' },
  KNOWLEDGE_EMPTY: { code: '3002', status: 400, message: '知识库为空' },
  TOPIC_LIMIT_EXCEEDED: { code: '3003', status: 400, message: '选题数量超限' },
  CONTENT_QUALITY_FAILED: { code: '3004', status: 400, message: '内容质量检查未通过' },
  PUBLISH_PLATFORM_ERROR: { code: '3005', status: 502, message: '平台发布失败' },
  PUBLISH_ACCOUNT_INVALID: { code: '3006', status: 400, message: '发布账号无效' },
  INDEXING_VERIFY_FAILED: { code: '3007', status: 502, message: '收录验证查询失败' },
  PIPELINE_STEP_FAILED: { code: '3008', status: 500, message: '流水线步骤执行失败' },
  CONTENT_VERSION_NOT_FOUND: { code: '3009', status: 404, message: '内容版本不存在' },

  BILLING_INSUFFICIENT: { code: '4001', status: 402, message: '余额不足' },
  BILLING_RECHARGE_FAILED: { code: '4002', status: 500, message: '充值失败' },

  LLM_PROVIDER_ERROR: { code: '5001', status: 502, message: 'LLM 服务调用失败' },
  LLM_TIMEOUT: { code: '5002', status: 504, message: 'LLM 调用超时' },
  LLM_ALL_PROVIDERS_DOWN: { code: '5003', status: 503, message: '所有 LLM 服务不可用' },
  LLM_RATE_LIMITED: { code: '5004', status: 429, message: 'LLM API 限流' },
} as const;

export type ErrorCodeKey = keyof typeof ErrorCodes;

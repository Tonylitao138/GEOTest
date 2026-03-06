/**
 * 短信安全防护 - 多层 Redis 限流
 *
 * 防护层级：
 * 1. IP 短频限流：同一 IP 60 秒内最多发 3 次短信
 * 2. 手机号短频限流：同一手机号 60 秒内最多发 1 次（防重复点击）
 * 3. 手机号日频限流：同一手机号每天最多发 10 次（防轰炸）
 * 4. IP 日频限流：同一 IP 每天最多触发 20 次短信（防代理轰炸）
 * 5. 验证码暴力破解防护：同一手机号错误次数 ≥ 5 次，锁定 30 分钟
 * 6. 全局短信日发量熔断：超过阈值后停止所有发送（防止账单爆炸）
 */

import { getRedisConnection } from './redis';

// ==================== 配置 ====================

const LIMITS = {
  IP_PER_MINUTE: 3,        // 同 IP 每分钟最多发 3 次
  IP_PER_DAY: 20,          // 同 IP 每天最多发 20 次
  PHONE_PER_MINUTE: 1,     // 同手机号每分钟最多发 1 次（60s冷却）
  PHONE_PER_DAY: 10,       // 同手机号每天最多发 10 次
  CODE_MAX_ATTEMPTS: 5,    // 验证码最多尝试 5 次
  CODE_LOCK_SECONDS: 1800, // 锁定 30 分钟
  GLOBAL_PER_DAY: 5000,    // 全局每日短信上限（熔断阈值）
};

// ==================== Key 工厂 ====================

function todayKey(): string {
  return new Date().toISOString().slice(0, 10); // "2026-03-04"
}

const keys = {
  ipMinute: (ip: string) => `sms:ip:min:${ip}`,
  ipDay: (ip: string) => `sms:ip:day:${ip}:${todayKey()}`,
  phoneMinute: (phone: string) => `sms:phone:min:${phone}`,
  phoneDay: (phone: string) => `sms:phone:day:${phone}:${todayKey()}`,
  codeAttempts: (phone: string) => `sms:attempts:${phone}`,
  globalDay: () => `sms:global:day:${todayKey()}`,
};

// ==================== 工具函数 ====================

async function incrWithTTL(key: string, ttlSeconds: number): Promise<number> {
  const redis = getRedisConnection();
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, ttlSeconds);
  return count;
}

async function getCount(key: string): Promise<number> {
  const redis = getRedisConnection();
  const val = await redis.get(key);
  return val ? parseInt(val, 10) : 0;
}

// ==================== 发送前检查 ====================

export interface SmsGuardResult {
  allowed: boolean;
  reason?: string;
  retryAfterSeconds?: number;
}

export async function checkSendAllowed(ip: string, phone: string): Promise<SmsGuardResult> {
  const redis = getRedisConnection();

  // 1. 全局熔断检查
  const globalCount = await getCount(keys.globalDay());
  if (globalCount >= LIMITS.GLOBAL_PER_DAY) {
    return { allowed: false, reason: '系统繁忙，请稍后再试', retryAfterSeconds: 3600 };
  }

  // 2. 手机号 60 秒冷却
  const phoneCooldown = await redis.ttl(keys.phoneMinute(phone));
  if (phoneCooldown > 0) {
    return { allowed: false, reason: `请 ${phoneCooldown} 秒后再试`, retryAfterSeconds: phoneCooldown };
  }

  // 3. 手机号日频
  const phoneDayCount = await getCount(keys.phoneDay(phone));
  if (phoneDayCount >= LIMITS.PHONE_PER_DAY) {
    return { allowed: false, reason: '今日发送次数已达上限，请明天再试', retryAfterSeconds: 86400 };
  }

  // 4. IP 分钟频率
  const ipMinCount = await getCount(keys.ipMinute(ip));
  if (ipMinCount >= LIMITS.IP_PER_MINUTE) {
    return { allowed: false, reason: '操作过于频繁，请稍后再试', retryAfterSeconds: 60 };
  }

  // 5. IP 日频
  const ipDayCount = await getCount(keys.ipDay(ip));
  if (ipDayCount >= LIMITS.IP_PER_DAY) {
    return { allowed: false, reason: '今日操作次数已达上限', retryAfterSeconds: 86400 };
  }

  return { allowed: true };
}

export async function recordSendSuccess(ip: string, phone: string): Promise<void> {
  await Promise.all([
    incrWithTTL(keys.ipMinute(ip), 60),
    incrWithTTL(keys.ipDay(ip), 86400),
    incrWithTTL(keys.phoneMinute(phone), 60),
    incrWithTTL(keys.phoneDay(phone), 86400),
    incrWithTTL(keys.globalDay(), 86400),
  ]);
}

// ==================== 验证码验证防护 ====================

export interface CodeVerifyGuardResult {
  allowed: boolean;
  reason?: string;
  attemptsLeft?: number;
}

export async function checkVerifyAllowed(phone: string): Promise<CodeVerifyGuardResult> {
  const redis = getRedisConnection();
  const attemptsKey = keys.codeAttempts(phone);

  const ttl = await redis.ttl(attemptsKey);
  const attempts = await getCount(attemptsKey);

  // key 存在且 TTL > 0 说明处于锁定期（5次失败后写了长 TTL）
  if (attempts >= LIMITS.CODE_MAX_ATTEMPTS && ttl > 0) {
    return {
      allowed: false,
      reason: `验证码错误次数过多，请 ${Math.ceil(ttl / 60)} 分钟后再试`,
      attemptsLeft: 0,
    };
  }

  return { allowed: true, attemptsLeft: LIMITS.CODE_MAX_ATTEMPTS - attempts };
}

export async function recordVerifyFailure(phone: string): Promise<number> {
  const redis = getRedisConnection();
  const attemptsKey = keys.codeAttempts(phone);

  const attempts = await redis.incr(attemptsKey);

  if (attempts === 1) {
    // 首次失败，设置 10 分钟窗口（验证码本身有效期）
    await redis.expire(attemptsKey, 600);
  }

  if (attempts >= LIMITS.CODE_MAX_ATTEMPTS) {
    // 达到上限，延长锁定为 30 分钟
    await redis.expire(attemptsKey, LIMITS.CODE_LOCK_SECONDS);
  }

  return attempts;
}

export async function clearVerifyAttempts(phone: string): Promise<void> {
  const redis = getRedisConnection();
  await redis.del(keys.codeAttempts(phone));
}

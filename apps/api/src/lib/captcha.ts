/**
 * 滑块验证 Token 系统
 *
 * 方案：服务端颁发一次性 captchaToken（有效期 5 分钟），
 * 前端滑块验证通过后携带此 token 请求发送短信。
 * 服务端消费 token（一次性，Redis 存储）后才允许发短信。
 *
 * 若接入第三方（如网易易盾、阿里云验证码2.0），只需替换 verifyCaptchaToken 函数。
 */

import { getRedisConnection } from './redis';
import crypto from 'crypto';

const CAPTCHA_TTL = 300; // 5 分钟有效
const KEY_PREFIX = 'captcha:token:';

// ==================== 服务端自实现（开发/轻量场景）====================

/**
 * 生成一个一次性 captchaToken，前端完成滑块后凭此发起短信请求
 */
export async function generateCaptchaToken(): Promise<string> {
  const token = crypto.randomBytes(24).toString('hex');
  const redis = getRedisConnection();
  await redis.setex(`${KEY_PREFIX}${token}`, CAPTCHA_TTL, '1');
  return token;
}

/**
 * 验证并消费 captchaToken（一次性）
 */
export async function consumeCaptchaToken(token: string): Promise<boolean> {
  if (!token) return false;
  const redis = getRedisConnection();
  const key = `${KEY_PREFIX}${token}`;
  // getdel 原子操作：取值并删除，防并发重放
  const val = await redis.getdel(key);
  return val === '1';
}

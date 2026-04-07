import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { createAccessToken, createRefreshToken, verifyRefreshToken } from '../lib/jwt';
import { requireAuth } from '../middleware/auth';
import { sendSmsCode, checkSmsCode } from '../lib/sms';
import { checkSendAllowed, recordSendSuccess, checkVerifyAllowed, recordVerifyFailure, clearVerifyAttempts } from '../lib/sms-guard';
import { generateCaptchaToken, consumeCaptchaToken } from '../lib/captcha';
import { AUTH } from '@geo/shared';

const BCRYPT_ROUNDS = 12;

function legacySha256(password: string): string {
  return crypto.createHash('sha256').update(password + (process.env.PASSWORD_SALT || 'geo-salt-2026')).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

async function verifyPassword(password: string, storedHash: string): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (storedHash.startsWith('$2')) {
    return { valid: await bcrypt.compare(password, storedHash), needsUpgrade: false };
  }
  const valid = legacySha256(password) === storedHash;
  return { valid, needsUpgrade: valid };
}

// 中国大陆手机号格式：1 开头 11 位
const phoneSchema = z.string().regex(/^1[3-9]\d{9}$/, '请输入有效的手机号');

const sendCodeSchema = z.object({
  phone: phoneSchema,
  captchaToken: z.string().min(1, '请完成滑块验证'),
  type: z.enum(['register', 'login']),
  referralCode: z.string().optional(),
});

const verifyCodeSchema = z.object({
  phone: phoneSchema,
  code: z.string().length(6, '验证码为6位数字'),
  type: z.enum(['register', 'login']),
  referralCode: z.string().optional(),
});

export const authRoutes = new Hono();

// ==================== 获取滑块 Token ====================

authRoutes.get('/captcha-token', async (c) => {
  const token = await generateCaptchaToken();
  return c.json({ success: true, data: { token } });
});

// ==================== 发送短信验证码 ====================

authRoutes.post('/send-code', zValidator('json', sendCodeSchema), async (c) => {
  const { phone, captchaToken, type } = c.req.valid('json');
  const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
    || c.req.header('x-real-ip')
    || 'unknown';

  // 1. 验证滑块 token（一次性消费）
  const captchaOk = await consumeCaptchaToken(captchaToken);
  if (!captchaOk) {
    return c.json({ success: false, error: { code: '2010', message: '验证失败，请重新完成滑块验证' } }, 400);
  }

  // 2. 注册时检查手机号是否已存在
  if (type === 'register') {
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      return c.json({ success: false, error: { code: '2006', message: '该手机号已注册' } }, 409);
    }
  }

  // 3. 登录时检查用户是否存在
  if (type === 'login') {
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      return c.json({ success: false, error: { code: '1002', message: '手机号未注册' } }, 404);
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return c.json({ success: false, error: { code: '2004', message: '账户已锁定，请稍后再试' } }, 403);
    }
    if (user.status === 'DISABLED') {
      return c.json({ success: false, error: { code: '2005', message: '账号已被禁用' } }, 403);
    }
  }

  // 4. Redis 多层限流检查
  const guard = await checkSendAllowed(ip, phone);
  if (!guard.allowed) {
    return c.json({
      success: false,
      error: { code: '4029', message: guard.reason || '请求过于频繁' },
      data: { retryAfterSeconds: guard.retryAfterSeconds },
    }, 429);
  }

  // 5. 发送短信（阿里云号码认证服务生成并返回验证码；未配置时返回固定 888888）
  let code: string;
  try {
    code = await sendSmsCode(phone);
  } catch (err: any) {
    const detail = err?.message || String(err);
    console.error(`[SMS] 发送失败: ${detail}`);
    const isProd = process.env.NODE_ENV === 'production';
    return c.json(
      {
        success: false,
        error: {
          code: '5002',
          message: isProd ? '验证码发送失败，请稍后重试' : `验证码发送失败：${detail}`,
        },
      },
      500,
    );
  }

  // 6. 存入数据库（用阿里云返回的验证码）
  await prisma.verificationCode.create({
    data: {
      phone,
      code,
      type: type.toUpperCase() as 'REGISTER' | 'LOGIN',
      expiresAt: new Date(Date.now() + AUTH.VERIFICATION_CODE_EXPIRES_MIN * 60 * 1000),
    },
  });

  // 7. 记录发送成功，更新限流计数
  await recordSendSuccess(ip, phone);

  return c.json({ success: true, data: { message: '验证码已发送' } });
});

// ==================== 验证验证码 ====================

authRoutes.post('/verify', zValidator('json', verifyCodeSchema), async (c) => {
  const { phone, code, type, referralCode } = c.req.valid('json');

  // 1. 暴力破解防护
  const verifyGuard = await checkVerifyAllowed(phone);
  if (!verifyGuard.allowed) {
    return c.json({
      success: false,
      error: { code: '2009', message: verifyGuard.reason || '验证次数超限' },
    }, 429);
  }

  // 2. 查找本地验证码记录（用于开发环境本地比对；生产环境由阿里云核验）
  const verification = await prisma.verificationCode.findFirst({
    where: {
      phone,
      type: type.toUpperCase() as 'REGISTER' | 'LOGIN',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!verification) {
    const attempts = await recordVerifyFailure(phone);
    const attemptsLeft = Math.max(0, 5 - attempts);
    return c.json({
      success: false,
      error: {
        code: '2001',
        message: attemptsLeft > 0
          ? `验证码无效或已过期，还剩 ${attemptsLeft} 次机会`
          : '验证码错误次数过多，账户已锁定',
      },
    }, 401);
  }

  // 3. 核验验证码（生产：调阿里云 CheckSmsVerifyCode；开发：本地比对）
  const passed = await checkSmsCode(phone, code, verification.code);
  if (!passed) {
    const attempts = await recordVerifyFailure(phone);
    const attemptsLeft = Math.max(0, 5 - attempts);
    return c.json({
      success: false,
      error: {
        code: '2001',
        message: attemptsLeft > 0
          ? `验证码错误，还剩 ${attemptsLeft} 次机会`
          : '验证码错误次数过多，账户已锁定',
      },
    }, 401);
  }

  // 4. 标记已使用
  await prisma.verificationCode.update({
    where: { id: verification.id },
    data: { usedAt: new Date() },
  });

  // 5. 清除暴力破解计数
  await clearVerifyAttempts(phone);

  let user;
  if (type === 'register') {
    let planType: 'FREE' | 'REFERRAL' = 'FREE';
    let referredBy: string | undefined;

    if (referralCode) {
      const referrer = await prisma.user.findUnique({ where: { referralCode } });
      if (referrer) {
        planType = 'REFERRAL';
        referredBy = referrer.id;
      }
    }

    const newReferralCode = crypto.randomBytes(4).toString('hex');

    user = await prisma.user.create({
      data: {
        phone,
        role: 'OWNER',
        status: 'ACTIVE',
        planType,
        referralCode: newReferralCode,
        referredBy,
      },
    });
    await prisma.wallet.create({ data: { userId: user.id, balance: 0 } });
  } else {
    user = await prisma.user.update({
      where: { phone },
      data: { loginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
  }

  const tokenPayload = {
    userId: user.id,
    email: user.email ?? '',
    role: user.role,
    planType: user.planType,
    companyId: user.companyId,
    parentId: user.parentId,
  };

  const [accessToken, refreshToken] = await Promise.all([
    createAccessToken(tokenPayload),
    createRefreshToken(tokenPayload),
  ]);

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      expiresIn: 3600,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        planType: user.planType,
        companyId: user.companyId,
        referralCode: user.referralCode,
      },
    },
  });
});

// ==================== Refresh Token ====================

authRoutes.post('/refresh', async (c) => {
  const body = await c.req.json();
  const { refreshToken } = body;

  if (!refreshToken) {
    return c.json({ success: false, error: { code: '2003', message: 'Token 无效' } }, 401);
  }

  try {
    const payload = await verifyRefreshToken(refreshToken);
    const user = await prisma.user.findUnique({ where: { id: payload.userId } });

    if (!user || user.status === 'DISABLED') {
      return c.json({ success: false, error: { code: '2003', message: 'Token 无效' } }, 401);
    }

    const tokenPayload = {
      userId: user.id,
      email: user.email ?? '',
      role: user.role,
      planType: user.planType,
      companyId: user.companyId,
      parentId: user.parentId,
    };

    const newAccessToken = await createAccessToken(tokenPayload);
    const newRefreshToken = await createRefreshToken(tokenPayload);

    return c.json({
      success: true,
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: 3600,
        user: {
          id: user.id,
          phone: user.phone,
          email: user.email,
          role: user.role,
          planType: user.planType,
          companyId: user.companyId,
          referralCode: user.referralCode,
        },
      },
    });
  } catch {
    return c.json({ success: false, error: { code: '2002', message: 'Token 已过期' } }, 401);
  }
});

// ==================== 登出 ====================

authRoutes.post('/logout', requireAuth, async (c) => {
  return c.json({ success: true, data: { message: '已登出' } });
});

// ==================== 密码登录（仅 SUPER_ADMIN 和 SPECIAL 账户）====================

const passwordLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRoutes.post('/password-login', zValidator('json', passwordLoginSchema), async (c) => {
  const { email, password } = c.req.valid('json');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return c.json({ success: false, error: { code: '1002', message: '账号或密码错误' } }, 401);
  }

  if (!user.passwordHash) {
    return c.json({ success: false, error: { code: '4003', message: '该账号不支持密码登录，请使用验证码登录' } }, 403);
  }

  if (user.status === 'DISABLED') {
    return c.json({ success: false, error: { code: '2005', message: '账号已被禁用' } }, 403);
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return c.json({ success: false, error: { code: '2004', message: '账户已锁定，请稍后再试' } }, 403);
  }

  const { valid, needsUpgrade } = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const attempts = user.loginAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        loginAttempts: attempts,
        ...(attempts >= AUTH.MAX_LOGIN_ATTEMPTS
          ? { lockedUntil: new Date(Date.now() + AUTH.LOCK_DURATION_MIN * 60 * 1000) }
          : {}),
      },
    });
    return c.json({ success: false, error: { code: '1002', message: '账号或密码错误' } }, 401);
  }

  const updateData: any = { loginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() };
  if (needsUpgrade) {
    updateData.passwordHash = await hashPassword(password);
  }
  await prisma.user.update({ where: { id: user.id }, data: updateData });

  const tokenPayload = {
    userId: user.id,
    email: user.email ?? '',
    role: user.role,
    planType: user.planType,
    companyId: user.companyId,
    parentId: user.parentId,
  };

  const [accessToken, refreshToken] = await Promise.all([
    createAccessToken(tokenPayload),
    createRefreshToken(tokenPayload),
  ]);

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      expiresIn: 3600,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        planType: user.planType,
        companyId: user.companyId,
        referralCode: user.referralCode,
      },
    },
  });
});

'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getCaptchaToken, sendSmsCode, verifySmsCode, passwordLogin } from '@/lib/auth';
import { Eye, EyeOff, LayoutDashboard, Shield } from 'lucide-react';
import SliderCaptcha from '@/components/SliderCaptcha';

type Step = 'phone' | 'code';
type Mode = 'login' | 'register';
type LoginMethod = 'sms' | 'password';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [step, setStep] = useState<Step>('phone');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('sms');

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showEntryChoice, setShowEntryChoice] = useState(false);

  // 验证通过回调
  const handleCaptchaVerified = useCallback((token: string) => {
    setCaptchaToken(token);
    setError('');
  }, []);

  // 倒计时
  function startCountdown(seconds: number) {
    setCountdown(seconds);
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) { clearInterval(timer); return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  // 发送短信
  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!captchaToken) {
      setError('请先完成滑块验证');
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError('请输入有效的手机号');
      return;
    }

    setLoading(true);
    try {
      await sendSmsCode(phone, captchaToken, mode === 'login' ? 'login' : 'register');
      setStep('code');
      startCountdown(60);
    } catch (err: any) {
      setError(err.message);
      // 验证码已消费，重置滑块
      setCaptchaToken('');
      setCaptchaReset((v) => !v);
    } finally {
      setLoading(false);
    }
  }

  // 重新发送
  async function handleResend() {
    if (countdown > 0) return;
    setError('');
    // 需要重新做滑块
    setCaptchaToken('');
    setCaptchaReset((v) => !v);
    setStep('phone');
  }

  // 验证短信验证码
  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await verifySmsCode(phone, code, mode === 'login' ? 'login' : 'register');
      if (data.user.role === 'SUPER_ADMIN') {
        setShowEntryChoice(true);
      } else {
        router.push('/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // 密码登录
  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await passwordLogin(email, password);
      if (data.user.role === 'SUPER_ADMIN') {
        setShowEntryChoice(true);
      } else {
        router.push('/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function switchMode(m: Mode) {
    setMode(m);
    setStep('phone');
    setError('');
    setCode('');
    setCaptchaToken('');
    setCaptchaReset((v) => !v);
  }

  function switchMethod(m: LoginMethod) {
    setLoginMethod(m);
    setStep('phone');
    setError('');
    setCode('');
    setCaptchaToken('');
    setCaptchaReset((v) => !v);
  }

  return (
    <div className="flex items-center justify-center min-h-screen p-4 bg-background">
      <div className="w-full max-w-sm space-y-6">

        {/* 标题 */}
        <div className="text-center space-y-3">
          <img src="/logo.png" alt="智荐通" className="w-12 h-12 mx-auto rounded-lg object-contain" />
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">智荐通</h1>
          <p className="text-sm text-muted-foreground">
            {mode === 'login' ? '登录账户' : '注册新账户'}
          </p>
        </div>

        {/* 登录方式切换（仅登录模式） */}
        {mode === 'login' && (
          <div className="flex rounded-md border border-border p-1 bg-muted/30 text-sm">
            <button
              type="button"
              onClick={() => switchMethod('sms')}
              className={`flex-1 py-1.5 rounded transition-all duration-200 ${
                loginMethod === 'sms'
                  ? 'bg-background text-foreground shadow-sm ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              手机验证码
            </button>
            <button
              type="button"
              onClick={() => switchMethod('password')}
              className={`flex-1 py-1.5 rounded transition-all duration-200 ${
                loginMethod === 'password'
                  ? 'bg-background text-foreground shadow-sm ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              密码登录
            </button>
          </div>
        )}

        {/* 密码登录表单（仅管理员/特殊账户） */}
        {mode === 'login' && loginMethod === 'password' ? (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">邮箱账号</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                required
                className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-1 focus:ring-foreground transition-shadow"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">登录密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="输入密码"
                  required
                  className="w-full px-3 py-2 pr-10 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-1 focus:ring-foreground transition-shadow"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 px-4 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? '登录中...' : '登录'}
            </button>
            <p className="text-xs text-center text-muted-foreground">
              仅限管理员及特殊账户使用
            </p>
          </form>

        ) : step === 'phone' ? (
          /* 手机号步骤 */
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">手机号</label>
              <div className="flex">
                <span className="flex items-center px-3 rounded-l-md border border-r-0 border-border bg-muted/50 text-sm text-muted-foreground select-none">
                  +86
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="请输入手机号"
                  maxLength={11}
                  required
                  className="flex-1 px-3 py-2 rounded-r-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-1 focus:ring-foreground transition-shadow"
                />
              </div>
            </div>

            {/* 滑块验证 */}
            <SliderCaptcha
              fetchToken={getCaptchaToken}
              onVerified={handleCaptchaVerified}
              reset={captchaReset}
            />

            <button
              type="submit"
              disabled={loading || !captchaToken}
              className="w-full py-2 px-4 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? '发送中...' : '获取验证码'}
            </button>
          </form>

        ) : (
          /* 验证码步骤 */
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="p-3 rounded-md bg-muted/50 border border-border text-sm text-muted-foreground">
              验证码已发送至 <span className="font-medium text-foreground">{phone}</span>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">验证码</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="输入 6 位验证码"
                maxLength={6}
                required
                className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm tracking-widest text-center font-mono focus:outline-none focus:ring-1 focus:ring-foreground transition-shadow"
              />
            </div>
            <button
              type="submit"
              disabled={loading || code.length < 6}
              className="w-full py-2 px-4 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? '验证中...' : '确认登录'}
            </button>
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => { setStep('phone'); setCode(''); setError(''); }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                修改手机号
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={countdown > 0}
                className={`transition-colors ${
                  countdown > 0
                    ? 'text-muted-foreground/50 cursor-default'
                    : 'text-foreground hover:underline cursor-pointer'
                }`}
              >
                {countdown > 0 ? `重新发送 (${countdown}s)` : '重新发送'}
              </button>
            </div>
          </form>
        )}

        {/* 错误提示 */}
        {error && (
          <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* 模式切换 */}
        {mode === 'login' && loginMethod === 'sms' && (
          <div className="text-center pt-2 border-t border-border/50">
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              没有账户？立即注册
            </button>
          </div>
        )}
        {mode === 'register' && (
          <div className="text-center pt-2 border-t border-border/50">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              已有账户？立即登录
            </button>
          </div>
        )}
      </div>

      {showEntryChoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-xl">
            <h2 className="text-base font-semibold text-foreground">选择进入页面</h2>
            <p className="mt-1 text-sm text-muted-foreground">当前为最高权限管理员，请选择本次登录后进入的位置。</p>
            <div className="mt-4 grid grid-cols-1 gap-3">
              <button
                onClick={() => router.push('/dashboard')}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 text-sm text-foreground">
                  <LayoutDashboard size={16} />
                  进入工作台
                </span>
                <span className="text-xs text-muted-foreground">业务操作页</span>
              </button>
              <button
                onClick={() => router.push('/admin')}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 text-sm text-foreground">
                  <Shield size={16} />
                  进入管理后台
                </span>
                <span className="text-xs text-muted-foreground">平台管理页</span>
              </button>
            </div>
            <button
              onClick={() => setShowEntryChoice(false)}
              className="mt-4 w-full rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-muted/40 transition-colors cursor-pointer"
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

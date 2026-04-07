'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getCaptchaToken, sendSmsCode, verifySmsCode, passwordLogin } from '@/lib/auth';
import { Eye, EyeOff, LayoutDashboard, Shield, X } from 'lucide-react';
import SliderCaptcha from '@/components/SliderCaptcha';

type Step = 'phone' | 'code';
type Mode = 'login' | 'register';
type LoginMethod = 'sms' | 'password';

interface LoginModalProps {
  onClose: () => void;
}

export default function LoginModal({ onClose }: LoginModalProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const referralCode = useMemo(() => searchParams.get('ref') || '', [searchParams]);
  const [mode, setMode] = useState<Mode>(referralCode ? 'register' : 'login');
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
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => setVisible(true), 16);
    return () => { clearTimeout(t); document.body.style.overflow = ''; };
  }, []);

  function handleClose() {
    setVisible(false);
    setTimeout(onClose, 220);
  }

  const handleCaptchaVerified = useCallback((token: string) => {
    setCaptchaToken(token);
    setError('');
  }, []);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, []);

  function startCountdown(seconds: number) {
    if (countdownRef.current) clearInterval(countdownRef.current);
    setCountdown(seconds);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) { clearInterval(countdownRef.current!); countdownRef.current = null; return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!captchaToken) { setError('请先完成滑块验证'); return; }
    if (!/^1[3-9]\d{9}$/.test(phone)) { setError('请输入有效的手机号'); return; }
    setLoading(true);
    try {
      await sendSmsCode(phone, captchaToken, mode === 'login' ? 'login' : 'register');
      setStep('code');
      startCountdown(60);
    } catch (err: any) {
      setError(err.message);
      setCaptchaToken('');
      setCaptchaReset((v) => !v);
    } finally { setLoading(false); }
  }

  async function handleResend() {
    if (countdown > 0) return;
    setError('');
    setCaptchaToken('');
    setCaptchaReset((v) => !v);
    setStep('phone');
  }

  function getPostLoginPath() {
    const plan = sessionStorage.getItem('pendingPlan');
    if (plan) return '/account?upgrade=1';
    return '/dashboard';
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await verifySmsCode(phone, code, mode === 'login' ? 'login' : 'register', mode === 'register' && referralCode ? referralCode : undefined);
      if (data.user.role === 'SUPER_ADMIN') setShowEntryChoice(true);
      else router.push(getPostLoginPath());
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(false); }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await passwordLogin(email, password);
      if (data.user.role === 'SUPER_ADMIN') setShowEntryChoice(true);
      else router.push(getPostLoginPath());
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(false); }
  }

  function switchMode(m: Mode) {
    setMode(m); setStep('phone'); setError(''); setCode('');
    setCaptchaToken(''); setCaptchaReset((v) => !v);
  }

  function switchMethod(m: LoginMethod) {
    setLoginMethod(m); setStep('phone'); setError(''); setCode('');
    setCaptchaToken(''); setCaptchaReset((v) => !v);
  }

  /* ── 统一色值 ── */
  const ACCENT = '#3ec6d8';
  const ACCENT_DIM = 'rgba(62,198,216,0.15)';
  const ACCENT_BORDER = 'rgba(62,198,216,0.25)';
  const CARD_BG = '#111111';
  const CARD_BORDER = 'rgba(255,255,255,0.09)';
  const TEXT = '#f0f0f0';
  const TEXT_DIM = 'rgba(240,240,240,0.4)';

  return (
    <>
      <style>{`
        .lm-input {
          width: 100%;
          padding: 10px 14px;
          border-radius: 10px;
          border: 1px solid rgba(255,255,255,0.1);
          background: rgba(255,255,255,0.04);
          color: #f0f0f0;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
          box-sizing: border-box;
        }
        .lm-input::placeholder { color: rgba(240,240,240,0.25); }
        .lm-input:focus {
          border-color: rgba(62,198,216,0.5);
          box-shadow: 0 0 0 3px rgba(62,198,216,0.1);
        }
        .lm-btn {
          width: 100%;
          padding: 11px;
          border-radius: 10px;
          background: #3ec6d8;
          color: #0d0d0d;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          border: none;
          transition: background 0.2s, transform 0.15s, opacity 0.2s;
        }
        .lm-btn:hover:not(:disabled) { background: #5dd1e1; transform: translateY(-1px); }
        .lm-btn:active:not(:disabled) { transform: translateY(0); }
        .lm-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .lm-scroll::-webkit-scrollbar { width: 4px; }
        .lm-scroll::-webkit-scrollbar-track { background: transparent; }
        .lm-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
        .lm-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.1) transparent; }
      `}</style>

      {/* 遮罩 */}
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        style={{
          background: 'rgba(0,0,0,0.72)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          opacity: visible ? 1 : 0,
          transition: 'opacity 0.22s ease',
        }}
      >
        {/* 卡片 */}
        <div
          className="lm-scroll relative w-full max-w-[390px] rounded-2xl"
          style={{
            background: CARD_BG,
            border: `1px solid ${CARD_BORDER}`,
            boxShadow: '0 32px 80px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.03)',
            maxHeight: '90vh',
            overflowY: 'auto',
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0) scale(1)' : 'translateY(18px) scale(0.97)',
            transition: 'transform 0.28s cubic-bezier(0.22,1,0.36,1), opacity 0.22s ease',
          }}
        >
          {/* 顶部细线 */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 h-px"
            style={{ background: `linear-gradient(90deg, transparent 0%, ${ACCENT} 50%, transparent 100%)`, opacity: 0.5 }} />

          <div className="relative p-7">
            {/* 关闭 */}
            <button
              onClick={handleClose}
              className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-full cursor-pointer transition-all duration-200"
              style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.35)', border: '1px solid rgba(255,255,255,0.07)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = '#fff'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
              aria-label="关闭"
            >
              <X size={14} />
            </button>

            {/* Logo + 标题 */}
            <div className="text-center mb-7">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl mb-4"
                style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}` }}>
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke={ACCENT} strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold mb-1" style={{ color: TEXT }}>
                {mode === 'login' ? '欢迎回来' : '创建账户'}
              </h2>
              <p className="text-sm" style={{ color: TEXT_DIM }}>
                {mode === 'login' ? '登录你的智荐通账户' : '注册智荐通，开始 GEO 优化'}
              </p>
            </div>

            {/* 登录方式切换 */}
            {mode === 'login' && (
              <div className="flex rounded-xl p-1 mb-6" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                {(['sms', 'password'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMethod(m)}
                    className="flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer"
                    style={loginMethod === m
                      ? { background: ACCENT_DIM, color: ACCENT, border: `1px solid ${ACCENT_BORDER}` }
                      : { color: 'rgba(255,255,255,0.38)', background: 'none', border: '1px solid transparent' }}
                  >
                    {m === 'sms' ? '手机验证码' : '密码登录'}
                  </button>
                ))}
              </div>
            )}

            {/* 密码登录 */}
            {mode === 'login' && loginMethod === 'password' ? (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: TEXT_DIM }}>邮箱账号</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.com" required className="lm-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: TEXT_DIM }}>登录密码</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="输入密码"
                      required
                      className="lm-input"
                      style={{ paddingRight: '40px' }}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer transition-colors"
                      style={{ color: 'rgba(255,255,255,0.28)', background: 'none', border: 'none', padding: 0 }}>
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={loading} className="lm-btn">{loading ? '登录中...' : '登录'}</button>
                <p className="text-xs text-center" style={{ color: 'rgba(255,255,255,0.2)' }}>仅限管理员及特殊账户使用</p>
              </form>

            ) : step === 'phone' ? (
              <form onSubmit={handleSendCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: TEXT_DIM }}>手机号</label>
                  <div className="flex">
                    <span className="flex items-center px-3 text-sm select-none flex-shrink-0"
                      style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRight: 'none', borderRadius: '10px 0 0 10px', color: 'rgba(255,255,255,0.35)' }}>
                      +86
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      placeholder="请输入手机号"
                      maxLength={11}
                      required
                      className="lm-input flex-1"
                      style={{ borderRadius: '0 10px 10px 0' }}
                    />
                  </div>
                </div>
                <SliderCaptcha fetchToken={getCaptchaToken} onVerified={handleCaptchaVerified} reset={captchaReset} />
                <button type="submit" disabled={loading || !captchaToken} className="lm-btn">
                  {loading ? '发送中...' : '获取验证码'}
                </button>
              </form>

            ) : (
              <form onSubmit={handleVerify} className="space-y-4">
                <div className="px-3 py-2.5 rounded-xl text-sm"
                  style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}`, color: TEXT_DIM }}>
                  验证码已发送至 <span className="font-semibold" style={{ color: ACCENT }}>{phone}</span>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: TEXT_DIM }}>验证码</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="输入 6 位验证码"
                    maxLength={6}
                    required
                    className="lm-input"
                    style={{ textAlign: 'center', letterSpacing: '0.4em', fontFamily: 'monospace' }}
                  />
                </div>
                <button type="submit" disabled={loading || code.length < 6} className="lm-btn">
                  {loading ? '验证中...' : '确认登录'}
                </button>
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => { setStep('phone'); setCode(''); setError(''); }}
                    className="cursor-pointer transition-colors text-xs"
                    style={{ color: 'rgba(255,255,255,0.3)', background: 'none', border: 'none', padding: 0 }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.65)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.3)')}>
                    修改手机号
                  </button>
                  <button type="button" onClick={handleResend} disabled={countdown > 0}
                    className="text-xs transition-colors"
                    style={{ cursor: countdown > 0 ? 'default' : 'pointer', color: countdown > 0 ? 'rgba(255,255,255,0.2)' : ACCENT, background: 'none', border: 'none', padding: 0 }}>
                    {countdown > 0 ? `重新发送 (${countdown}s)` : '重新发送'}
                  </button>
                </div>
              </form>
            )}

            {/* 错误 */}
            {error && (
              <div className="mt-4 px-3 py-2.5 rounded-xl text-sm"
                style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#fca5a5' }}>
                {error}
              </div>
            )}

            {/* 切换注册/登录 */}
            {mode === 'login' && loginMethod === 'sms' && (
              <div className="mt-6 pt-5 text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.25)' }}>没有账户？</span>
                <button type="button" onClick={() => switchMode('register')}
                  className="cursor-pointer ml-1 text-xs font-medium transition-colors"
                  style={{ color: ACCENT, background: 'none', border: 'none', padding: 0 }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#5dd1e1')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = ACCENT)}>
                  立即注册
                </button>
              </div>
            )}
            {mode === 'register' && (
              <div className="mt-6 pt-5 text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.25)' }}>已有账户？</span>
                <button type="button" onClick={() => switchMode('login')}
                  className="cursor-pointer ml-1 text-xs font-medium transition-colors"
                  style={{ color: ACCENT, background: 'none', border: 'none', padding: 0 }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#5dd1e1')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = ACCENT)}>
                  立即登录
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 管理员入口选择 */}
      {showEntryChoice && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(16px)' }}>
          <div className="w-full max-w-sm rounded-2xl p-6"
            style={{ background: '#111111', border: `1px solid ${CARD_BORDER}`, boxShadow: '0 24px 80px rgba(0,0,0,0.7)' }}>
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-px"
              style={{ background: `linear-gradient(90deg, transparent 0%, ${ACCENT} 50%, transparent 100%)`, opacity: 0.5 }} />
            <h2 className="text-base font-bold mb-1" style={{ color: TEXT }}>选择进入页面</h2>
            <p className="text-sm mb-5" style={{ color: TEXT_DIM }}>当前为最高权限管理员，请选择本次进入的位置。</p>
            <div className="space-y-2.5">
              <button onClick={() => router.push('/dashboard')}
                className="w-full flex items-center justify-between rounded-xl px-4 py-3 text-left cursor-pointer transition-all duration-200"
                style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}`, color: TEXT }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(62,198,216,0.22)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = ACCENT_DIM; }}>
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <LayoutDashboard size={15} style={{ color: ACCENT }} />进入工作台
                </span>
                <span className="text-xs" style={{ color: TEXT_DIM }}>业务操作页</span>
              </button>
              <button onClick={() => router.push('/admin')}
                className="w-full flex items-center justify-between rounded-xl px-4 py-3 text-left cursor-pointer transition-all duration-200"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: TEXT }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}>
                <span className="flex items-center gap-2.5 text-sm font-medium">
                  <Shield size={15} style={{ color: 'rgba(255,255,255,0.5)' }} />进入管理后台
                </span>
                <span className="text-xs" style={{ color: TEXT_DIM }}>平台管理页</span>
              </button>
            </div>
            <button onClick={() => setShowEntryChoice(false)}
              className="mt-4 w-full rounded-xl px-3 py-2.5 text-sm cursor-pointer transition-all duration-200"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.3)' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}>
              取消
            </button>
          </div>
        </div>
      )}
    </>
  );
}

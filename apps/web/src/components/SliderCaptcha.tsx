'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { CheckCircle, RefreshCw } from 'lucide-react';

interface SliderCaptchaProps {
  onVerified: (token: string) => void;
  fetchToken: () => Promise<string>;
  reset?: boolean;
}

const TRACK_WIDTH = 280;
const HANDLE_SIZE = 40;
const PASS_THRESHOLD = 0.9; // 拉到 90% 以上算通过

export default function SliderCaptcha({ onVerified, fetchToken, reset }: SliderCaptchaProps) {
  const [mounted, setMounted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState(0);
  const [verified, setVerified] = useState(false);
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const startXRef = useRef(0);

  const maxX = TRACK_WIDTH - HANDLE_SIZE;

  // 仅客户端渲染，避免 hydration 不匹配
  useEffect(() => { setMounted(true); }, []);

  const loadToken = useCallback(async () => {
    setLoading(true);
    try {
      const t = await fetchToken();
      setToken(t);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [fetchToken]);

  useEffect(() => { loadToken(); }, [loadToken]);

  useEffect(() => {
    if (reset) {
      setPosition(0);
      setVerified(false);
      setFailed(false);
      loadToken();
    }
  }, [reset, loadToken]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (verified || loading) return;
    setIsDragging(true);
    setFailed(false);
    startXRef.current = e.clientX - position;
    e.preventDefault();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (verified || loading) return;
    setIsDragging(true);
    setFailed(false);
    startXRef.current = e.touches[0].clientX - position;
  };

  const handleMove = useCallback((clientX: number) => {
    if (!isDragging) return;
    const newPos = Math.max(0, Math.min(clientX - startXRef.current, maxX));
    setPosition(newPos);
  }, [isDragging, maxX]);

  const handleEnd = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);

    const progress = position / maxX;
    if (progress >= PASS_THRESHOLD) {
      setPosition(maxX);
      setVerified(true);
      onVerified(token);
    } else {
      setFailed(true);
      setTimeout(() => {
        setPosition(0);
        setFailed(false);
      }, 500);
    }
  }, [isDragging, position, maxX, token, onVerified]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX);
    const onTouchMove = (e: TouchEvent) => handleMove(e.touches[0].clientX);
    const onUp = () => handleEnd();

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onUp);
      window.addEventListener('touchmove', onTouchMove);
      window.addEventListener('touchend', onUp);
    }
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [isDragging, handleMove, handleEnd]);

  const handleRefresh = async () => {
    setPosition(0);
    setVerified(false);
    setFailed(false);
    await loadToken();
  };

  // SSR 阶段返回占位
  if (!mounted) {
    return (
      <div className="space-y-1.5">
        <span className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>拖动滑块完成验证</span>
        <div className="relative h-10 rounded-lg" style={{ width: TRACK_WIDTH, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)' }} />
      </div>
    );
  }

  const fillWidth = position + HANDLE_SIZE / 2;

  const trackStyle = verified
    ? { border: '1px solid rgba(62,198,216,0.4)', background: 'rgba(62,198,216,0.07)' }
    : failed
    ? { border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.06)' }
    : { border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)' };

  const fillStyle = verified
    ? { background: 'rgba(62,198,216,0.2)' }
    : failed
    ? { background: 'rgba(239,68,68,0.15)' }
    : { background: 'rgba(255,255,255,0.07)' };

  const handleStyle = verified
    ? { background: '#3ec6d8', cursor: 'default' }
    : isDragging
    ? { background: 'rgba(255,255,255,0.2)', cursor: 'grabbing', transform: 'scale(1.05)' }
    : failed
    ? { background: 'rgba(239,68,68,0.5)', cursor: 'grab' }
    : { background: 'rgba(255,255,255,0.15)', cursor: 'grab' };

  const textColor = verified ? '#3ec6d8' : failed ? 'rgba(239,68,68,0.8)' : 'rgba(255,255,255,0.28)';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
          {verified ? '验证通过' : '拖动滑块到最右端完成验证'}
        </span>
        {!verified && (
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="transition-colors disabled:opacity-40"
            style={{ color: 'rgba(255,255,255,0.25)', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }}
            title="刷新验证"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      {/* 滑轨 */}
      <div
        className="relative h-10 rounded-lg select-none overflow-hidden transition-colors"
        style={{ width: TRACK_WIDTH, ...trackStyle }}
      >
        {/* 填充条 */}
        <div
          className="absolute left-0 top-0 bottom-0 rounded-lg"
          style={{ width: fillWidth, transition: isDragging ? 'none' : 'width 0.3s ease', ...fillStyle }}
        />

        {/* 提示文字 */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-xs font-medium transition-opacity"
            style={{ color: textColor, opacity: position > 30 && !verified ? 0 : 0.9 }}>
            {verified ? '验证成功' : failed ? '请重试' : '向右滑动'}
          </span>
          {verified && <CheckCircle size={14} style={{ color: '#3ec6d8', marginLeft: 6 }} />}
        </div>

        {/* 滑块手柄 */}
        <div
          className="absolute top-1 bottom-1 rounded-md flex items-center justify-center shadow-md select-none transition-colors"
          style={{ left: position, width: HANDLE_SIZE, transition: isDragging ? 'none' : 'left 0.3s ease', ...handleStyle }}
          onMouseDown={verified ? undefined : handleMouseDown}
          onTouchStart={verified ? undefined : handleTouchStart}
        >
          {verified ? (
            <CheckCircle size={16} style={{ color: '#0d0d0d' }} />
          ) : (
            <span className="text-lg font-bold select-none" style={{ color: isDragging ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)' }}>
              ›
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

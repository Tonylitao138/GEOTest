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
        <span className="text-xs text-gray-400">拖动滑块完成验证</span>
        <div
          className="relative h-10 rounded-lg border border-gray-700 bg-gray-800/60"
          style={{ width: TRACK_WIDTH }}
        />
      </div>
    );
  }

  const fillWidth = position + HANDLE_SIZE / 2;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-400">
          {verified ? '验证通过' : '拖动滑块到最右端完成验证'}
        </span>
        {!verified && (
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="text-gray-500 hover:text-gray-300 transition-colors disabled:opacity-40"
            title="刷新验证"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      {/* 滑轨 */}
      <div
        className={`relative h-10 rounded-lg border select-none overflow-hidden transition-colors ${
          verified
            ? 'border-emerald-600 bg-emerald-950/40'
            : failed
            ? 'border-red-600 bg-red-950/30'
            : 'border-gray-700 bg-gray-800/60'
        }`}
        style={{ width: TRACK_WIDTH }}
      >
        {/* 填充条 */}
        <div
          className={`absolute left-0 top-0 bottom-0 rounded-lg transition-colors ${
            verified ? 'bg-emerald-700/50' : failed ? 'bg-red-700/40' : 'bg-foreground text-background/30'
          }`}
          style={{ width: fillWidth, transition: isDragging ? 'none' : 'width 0.3s ease' }}
        />

        {/* 提示文字 */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className={`text-xs font-medium transition-opacity ${
            verified ? 'text-emerald-400' : failed ? 'text-destructive' : 'text-gray-500'
          } ${position > 30 && !verified ? 'opacity-0' : 'opacity-70'}`}>
            {verified ? '验证成功' : failed ? '请重试' : '向右滑动'}
          </span>
          {verified && (
            <CheckCircle size={14} className="text-emerald-400 ml-1.5" />
          )}
        </div>

        {/* 滑块手柄 */}
        <div
          className={`absolute top-1 bottom-1 rounded-md flex items-center justify-center shadow-md select-none ${
            verified
              ? 'bg-emerald-500 cursor-default'
              : isDragging
              ? 'cursor-grabbing bg-muted/500 scale-105'
              : failed
              ? 'bg-destructive/100 cursor-grab'
              : 'bg-gray-200 hover:bg-white cursor-grab'
          }`}
          style={{
            left: position,
            width: HANDLE_SIZE,
            transition: isDragging ? 'none' : 'left 0.3s ease',
          }}
          onMouseDown={verified ? undefined : handleMouseDown}
          onTouchStart={verified ? undefined : handleTouchStart}
        >
          {verified ? (
            <CheckCircle size={16} className="text-background" />
          ) : (
            <span className={`text-lg font-bold select-none ${isDragging ? 'text-background' : 'text-gray-500'}`}>
              ›
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

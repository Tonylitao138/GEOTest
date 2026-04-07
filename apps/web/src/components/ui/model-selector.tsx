'use client';

import { useState, useEffect } from 'react';
import { apiFetch } from '@/lib/api';
import { ChevronDown, Cpu } from 'lucide-react';

interface ProviderOption {
  name: string;
  label: string;
  hasApiKey: boolean;
}

interface ModelSelectorProps {
  value: string;
  onChange: (provider: string) => void;
  className?: string;
  placeholder?: string;
}

const PROVIDER_LABEL: Record<string, string> = {
  deepseek: 'DeepSeek', qwen: '通义千问', doubao: '豆包',
  wenxin: '文心一言', kimi: 'Kimi', zhipu: '智谱清言', spark: '讯飞星火', hunyuan: '腾讯混元',
};

/** 返回"实际生成所用模型"的显示名称：手动选了就用手动的，否则用首选模型，否则用 fallback */
export function useActiveProviderLabel(selectedProvider: string, preferredLabel: string, fallback = 'LLM'): string {
  if (selectedProvider) return PROVIDER_LABEL[selectedProvider] || selectedProvider;
  if (preferredLabel) return preferredLabel;
  return fallback;
}

/** 加载用户首选模型标签，供各生成页面在进度提示中使用 */
export function usePreferredProviderLabel(): string {
  const [label, setLabel] = useState('');
  useEffect(() => {
    apiFetch<{ providers: ProviderOption[]; preferredProvider?: string }>('/llm-config')
      .then((data) => {
        if (data.preferredProvider) {
          const pref = (data.providers || []).find((p) => p.name === data.preferredProvider);
          if (pref) setLabel(pref.label);
        }
      })
      .catch(() => {});
  }, []);
  return label;
}

export function ModelSelector({ value, onChange, className = '', placeholder = '自动选择（首选模型）' }: ModelSelectorProps) {
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [preferredLabel, setPreferredLabel] = useState<string>('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    apiFetch<{ providers: ProviderOption[]; preferredProvider?: string }>('/llm-config')
      .then((data) => {
        const available = (data.providers || []).filter((p) => p.hasApiKey);
        setProviders(available);
        if (data.preferredProvider) {
          const pref = available.find((p) => p.name === data.preferredProvider);
          if (pref) setPreferredLabel(pref.label);
        }
      })
      .catch(() => {});
  }, []);

  const selected = providers.find((p) => p.name === value);
  const defaultPlaceholder = preferredLabel ? `首选：${preferredLabel}` : placeholder;
  const displayLabel = selected ? selected.label : defaultPlaceholder;

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border rounded-lg bg-card hover:bg-muted transition-colors cursor-pointer text-foreground/80 hover:text-foreground"
      >
        <Cpu size={12} className="text-muted-foreground" />
        <span>{displayLabel}</span>
        <ChevronDown size={11} className="text-muted-foreground" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-20 bg-card border border-border rounded-lg shadow-lg py-1 min-w-[140px]">
            <button
              type="button"
              onClick={() => { onChange(''); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs hover:bg-muted transition-colors cursor-pointer ${!value ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
            >
              {preferredLabel ? `首选：${preferredLabel}（自动）` : placeholder}
            </button>
            {providers.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => { onChange(p.name); setOpen(false); }}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-muted transition-colors cursor-pointer ${value === p.name ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
              >
                {p.label}
              </button>
            ))}
            {providers.length === 0 && (
              <div className="px-3 py-1.5 text-xs text-muted-foreground">暂无已配置模型</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

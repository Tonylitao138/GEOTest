'use client';

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
}

interface OnboardingContextType {
  steps: OnboardingStep[];
  currentStep: number;
  isActive: boolean;
  completeStep: (id: string) => void;
  skipOnboarding: () => void;
  startOnboarding: () => void;
}

const STORAGE_KEY = 'geo_onboarding';

const defaultSteps: OnboardingStep[] = [
  { id: 'company', title: '配置企业信息', description: '填写企业名称、行业、网站', completed: false },
  { id: 'knowledge', title: '导入知识库', description: '上传产品文档或输入网页链接', completed: false },
  { id: 'topic', title: '首次选题', description: '让系统为您生成第一批选题', completed: false },
  { id: 'content', title: '首次生成', description: '选择一个选题生成 GEO 优化内容', completed: false },
  { id: 'publish', title: '首次发布', description: '将内容发布到目标平台', completed: false },
];

const OnboardingContext = createContext<OnboardingContextType | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [steps, setSteps] = useState<OnboardingStep[]>(() => {
    if (typeof window === 'undefined') return defaultSteps;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { return JSON.parse(saved); } catch { return defaultSteps; }
    }
    return defaultSteps;
  });

  const [isActive, setIsActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY + '_skipped') !== 'true';
  });

  const currentStep = steps.findIndex((s) => !s.completed);

  const completeStep = useCallback((id: string) => {
    setSteps((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, completed: true } : s));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const skipOnboarding = useCallback(() => {
    setIsActive(false);
    localStorage.setItem(STORAGE_KEY + '_skipped', 'true');
  }, []);

  const startOnboarding = useCallback(() => {
    setIsActive(true);
    localStorage.removeItem(STORAGE_KEY + '_skipped');
  }, []);

  return (
    <OnboardingContext.Provider value={{ steps, currentStep, isActive, completeStep, skipOnboarding, startOnboarding }}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used within OnboardingProvider');
  return ctx;
}

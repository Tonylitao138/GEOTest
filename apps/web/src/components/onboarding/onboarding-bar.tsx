'use client';

import { useOnboarding } from './onboarding-provider';

export function OnboardingBar() {
  const { steps, currentStep, isActive, skipOnboarding } = useOnboarding();

  if (!isActive || currentStep === -1) return null;

  const completedCount = steps.filter((s) => s.completed).length;
  const progress = Math.round((completedCount / steps.length) * 100);

  return (
    <div className="border-b border-[var(--border)] bg-[var(--muted)]">
      <div className="max-w-6xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">
            新手引导 ({completedCount}/{steps.length})
          </span>
          <button
            onClick={skipOnboarding}
            className="text-xs text-[var(--muted-foreground)] hover:underline"
          >
            跳过引导
          </button>
        </div>

        <div className="w-full h-1.5 bg-[var(--border)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--primary)] rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex gap-1 mt-2">
          {steps.map((step, i) => (
            <div
              key={step.id}
              className={`flex-1 text-center text-xs py-1 rounded ${
                step.completed
                  ? 'text-[var(--primary)] font-medium'
                  : i === currentStep
                    ? 'text-[var(--foreground)] font-medium'
                    : 'text-[var(--muted-foreground)]'
              }`}
            >
              {step.completed ? '✓' : i + 1}. {step.title}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

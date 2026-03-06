import { OnboardingProvider } from '@/components/onboarding/onboarding-provider';
import MainLayout from '@/components/layout/MainLayout';

export default function MainRouteLayout({ children }: { children: React.ReactNode }) {
  return (
    <OnboardingProvider>
      <MainLayout>
        {children}
      </MainLayout>
    </OnboardingProvider>
  );
}
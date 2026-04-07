'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import LoginModal from '@/components/LoginModal';

export default function LoginPage() {
  const router = useRouter();
  return (
    <Suspense>
      <LoginModal onClose={() => router.replace('/')} />
    </Suspense>
  );
}

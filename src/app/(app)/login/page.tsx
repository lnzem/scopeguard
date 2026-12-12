import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/session';

async function LoginGate() {
  const user = await getCurrentUser();
  if (user) {
    redirect('/projects');
  }
  return <AuthForm />;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="text-sm text-zinc-500">Loading...</div>}>
        <LoginGate />
      </Suspense>
    </main>
  );
}

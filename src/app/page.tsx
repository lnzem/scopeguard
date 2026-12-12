import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';

async function HomeRedirect() {
  const user = await getCurrentUser();
  redirect(user ? '/projects' : '/login');
  return null;
}

export default function Home() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading...</div>}>
      <HomeRedirect />
    </Suspense>
  );
}

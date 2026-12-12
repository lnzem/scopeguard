'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { slug: 'settings', label: 'Members & Settings' },
  { slug: 'baseline', label: 'Baseline (M3)' },
  { slug: 'tasks', label: 'Tasks (M4)' },
  { slug: 'dashboard', label: 'Dashboard (M5)' },
  { slug: 'changes', label: 'Change Log (M4)' },
];

export function ProjectNav({ projectId }: { projectId: number }) {
  const pathname = usePathname();
  const base = `/project/${projectId}`;

  return (
    <nav className="flex flex-wrap gap-1 border-b border-zinc-200 pb-3">
      {TABS.map((tab) => {
        const href = `${base}/${tab.slug}`;
        const active = pathname === href;
        const upcoming = tab.slug !== 'settings';
        return (
          <Link
            key={tab.slug}
            href={href}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
              active
                ? 'bg-zinc-900 text-white'
                : upcoming
                  ? 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600'
                  : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

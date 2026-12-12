'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export interface ProjectCardItem {
  ProjectID: number;
  ProjectName: string;
  Description: string | null;
  SizeUnit: 'HOURS' | 'POINTS';
  MemberRole: 'OWNER' | 'MEMBER' | 'ADVISER';
  IsLocked: number;
  TotalSize: string;
}

const ROLE_BADGE: Record<ProjectCardItem['MemberRole'], string> = {
  OWNER: 'bg-zinc-900 text-white',
  MEMBER: 'bg-blue-50 text-blue-700 border border-blue-200',
  ADVISER: 'bg-zinc-100 text-zinc-700 border border-zinc-200',
};

export function ProjectsView({ initialProjects }: { initialProjects: ProjectCardItem[] }) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [sizeUnit, setSizeUnit] = useState<'HOURS' | 'POINTS'>('HOURS');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCreating(true);

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectName, description, sizeUnit }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to create project.');
        return;
      }

      const listRes = await fetch('/api/projects');
      if (listRes.ok) {
        const listData = await listRes.json();
        setProjects(listData.projects ?? []);
      }

      setProjectName('');
      setDescription('');
      setSizeUnit('HOURS');
      router.push(`/project/${data.projectId}/settings`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <section className="lg:col-span-2">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-zinc-900">Your Projects</h1>
          <span className="text-sm text-zinc-500">{projects.length} total</span>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
            No projects yet. Create one on the right or ask an Owner to add you.
          </div>
        ) : (
          <div className="space-y-3">
            {projects.map((p) => (
              <Link
                key={p.ProjectID}
                href={`/project/${p.ProjectID}`}
                className="block rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-400"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-900">{p.ProjectName}</h2>
                    {p.Description && (
                      <p className="mt-1 text-sm text-zinc-600">{p.Description}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE[p.MemberRole]}`}
                  >
                    {p.MemberRole}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                  <span>Unit: {p.SizeUnit}</span>
                  <span>
                    Baseline:{' '}
                    {p.IsLocked ? `Locked (${p.TotalSize} ${p.SizeUnit})` : 'Unlocked'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-zinc-900">New Project</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Initializes project, Owner membership, unlocked baseline, and default limits (10% / 20%).
          </p>

          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div>
              <label htmlFor="projectName" className="block text-sm font-medium text-zinc-700">
                Project name
              </label>
              <input
                id="projectName"
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Capstone Scope Tracker"
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-zinc-700">
                Description (optional)
              </label>
              <textarea
                id="description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary..."
                className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sizeUnit" className="block text-sm font-medium text-zinc-700">
                Size unit
              </label>
              <select
                id="sizeUnit"
                value={sizeUnit}
                onChange={(e) => setSizeUnit(e.target.value as 'HOURS' | 'POINTS')}
                className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
              >
                <option value="HOURS">HOURS</option>
                <option value="POINTS">POINTS</option>
              </select>
            </div>

            {error && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create project'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

import { Suspense, type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { ProjectNav } from '@/components/ProjectNav';
import { getProjectMembership } from '@/lib/projects';
import { getCurrentUser } from '@/lib/session';

async function ProjectShell({
  projectIdParam,
  children,
}: {
  projectIdParam: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const { id } = await projectIdParam;
  const projectId = Number(id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    notFound();
  }

  const project = await getProjectMembership(projectId, user.userId);
  if (!project) {
    notFound();
  }

  return (
    <>
      <AppHeader fullName={user.fullName} email={user.email} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                {project.ProjectName}
              </h1>
              <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-800">
                {project.MemberRole}
              </span>
            </div>
            {project.Description && (
              <p className="mt-1 text-sm text-zinc-600">{project.Description}</p>
            )}
          </div>
          <div className="text-right text-xs text-zinc-500">
            <p>Unit: {project.SizeUnit}</p>
            <p>
              Baseline:{' '}
              {Number(project.IsLocked)
                ? `Locked (${project.TotalSize} ${project.SizeUnit})`
                : 'Unlocked'}
            </p>
          </div>
        </div>

        <ProjectNav projectId={projectId} />
        <div className="mt-6">{children}</div>
      </main>
    </>
  );
}

export default function ProjectLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading project...</div>}>
      <ProjectShell projectIdParam={params}>{children}</ProjectShell>
    </Suspense>
  );
}

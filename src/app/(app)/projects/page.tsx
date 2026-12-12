import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { ProjectCardItem, ProjectsView } from '@/components/ProjectsView';
import { getUserProjects } from '@/lib/projects';
import { getCurrentUser } from '@/lib/session';

async function ProjectsContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const rows = await getUserProjects(user.userId);
  const projects: ProjectCardItem[] = rows.map((r) => ({
    ProjectID: r.ProjectID,
    ProjectName: r.ProjectName,
    Description: r.Description,
    SizeUnit: r.SizeUnit,
    MemberRole: r.MemberRole,
    IsLocked: Number(r.IsLocked),
    TotalSize: String(r.TotalSize),
  }));

  return (
    <>
      <AppHeader fullName={user.fullName} email={user.email} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <ProjectsView initialProjects={projects} />
      </main>
    </>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading projects...</div>}>
      <ProjectsContent />
    </Suspense>
  );
}

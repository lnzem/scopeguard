import { notFound, redirect } from 'next/navigation';
import { MemberItem, MembersPanel } from '@/components/MembersPanel';
import { getProjectMembers, getProjectMembership } from '@/lib/projects';
import { getCurrentUser } from '@/lib/session';

export default async function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const { id } = await params;
  const projectId = Number(id);
  const project = await getProjectMembership(projectId, user.userId);
  if (!project) {
    notFound();
  }

  const rows = await getProjectMembers(projectId);
  const members: MemberItem[] = rows.map((r) => ({
    UserID: r.UserID,
    FullName: r.FullName,
    Email: r.Email,
    MemberRole: r.MemberRole,
    JoinedAt: new Date(r.JoinedAt).toISOString(),
  }));

  return (
    <MembersPanel
      projectId={projectId}
      currentUserId={user.userId}
      isOwner={project.MemberRole === 'OWNER'}
      initialMembers={members}
    />
  );
}

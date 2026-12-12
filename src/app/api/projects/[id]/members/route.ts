import { RowDataPacket } from 'mysql2/promise';
import { NextResponse } from 'next/server';
import { execute, query } from '@/lib/db';
import { getProjectMembers, MemberRole, requireProjectRole } from '@/lib/projects';
import { requireApiUser } from '@/lib/session';

const VALID_ROLES: MemberRole[] = ['OWNER', 'MEMBER', 'ADVISER'];

interface UserLookupRow extends RowDataPacket {
  UserID: number;
  FullName: string;
  Email: string;
}

interface OwnerCountRow extends RowDataPacket {
  ownerCount: number;
  targetRole: MemberRole | null;
}

async function ensureNotLastOwner(projectId: number, targetUserId: number): Promise<NextResponse | null> {
  const rows = await query<OwnerCountRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM ProjectMembers WHERE ProjectID = ? AND MemberRole = 'OWNER') AS ownerCount,
       (SELECT MemberRole FROM ProjectMembers WHERE ProjectID = ? AND UserID = ?) AS targetRole`,
    [projectId, projectId, targetUserId]
  );
  const row = rows[0];
  if (row?.targetRole === 'OWNER' && Number(row.ownerCount) <= 1) {
    return NextResponse.json(
      { error: 'Project must retain at least one OWNER.' },
      { status: 400 }
    );
  }
  return null;
}

export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/projects/[id]/members'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const projectId = Number(id);
  const guard = await requireProjectRole(projectId, auth.user.userId);
  if (guard.error) return guard.error;

  const members = await getProjectMembers(projectId);
  return NextResponse.json({ members });
}

export async function POST(
  request: Request,
  ctx: RouteContext<'/api/projects/[id]/members'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const projectId = Number(id);
  const guard = await requireProjectRole(projectId, auth.user.userId, ['OWNER']);
  if (guard.error) return guard.error;

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const memberRole: MemberRole = VALID_ROLES.includes(body?.memberRole) ? body.memberRole : 'MEMBER';

  if (!email) {
    return NextResponse.json({ error: 'Member email is required.' }, { status: 400 });
  }

  const users = await query<UserLookupRow[]>(
    'SELECT UserID, FullName, Email FROM Users WHERE Email = ? LIMIT 1',
    [email]
  );
  const targetUser = users[0];
  if (!targetUser) {
    return NextResponse.json({ error: 'No registered user found with that email.' }, { status: 404 });
  }

  if (memberRole !== 'OWNER') {
    const blocked = await ensureNotLastOwner(projectId, targetUser.UserID);
    if (blocked) return blocked;
  }

  await execute(
    `INSERT INTO ProjectMembers (ProjectID, UserID, MemberRole)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE MemberRole = VALUES(MemberRole)`,
    [projectId, targetUser.UserID, memberRole]
  );

  const members = await getProjectMembers(projectId);
  return NextResponse.json({ members }, { status: 201 });
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<'/api/projects/[id]/members'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const projectId = Number(id);
  const guard = await requireProjectRole(projectId, auth.user.userId, ['OWNER']);
  if (guard.error) return guard.error;

  const body = await request.json().catch(() => null);
  const targetUserId = Number(body?.userId);
  const memberRole = body?.memberRole as MemberRole;

  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !VALID_ROLES.includes(memberRole)) {
    return NextResponse.json({ error: 'Valid userId and memberRole are required.' }, { status: 400 });
  }

  if (memberRole !== 'OWNER') {
    const blocked = await ensureNotLastOwner(projectId, targetUserId);
    if (blocked) return blocked;
  }

  const res = await execute(
    'UPDATE ProjectMembers SET MemberRole = ? WHERE ProjectID = ? AND UserID = ?',
    [memberRole, projectId, targetUserId]
  );
  if (res.affectedRows === 0) {
    return NextResponse.json({ error: 'Member not found in this project.' }, { status: 404 });
  }

  const members = await getProjectMembers(projectId);
  return NextResponse.json({ members });
}

export async function DELETE(
  request: Request,
  ctx: RouteContext<'/api/projects/[id]/members'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const projectId = Number(id);
  const guard = await requireProjectRole(projectId, auth.user.userId, ['OWNER']);
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const queryUserId = url.searchParams.get('userId');
  const body = queryUserId ? null : await request.json().catch(() => null);
  const targetUserId = Number(queryUserId ?? body?.userId);

  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return NextResponse.json({ error: 'Valid userId is required.' }, { status: 400 });
  }

  const blocked = await ensureNotLastOwner(projectId, targetUserId);
  if (blocked) return blocked;

  const res = await execute(
    'DELETE FROM ProjectMembers WHERE ProjectID = ? AND UserID = ?',
    [projectId, targetUserId]
  );
  if (res.affectedRows === 0) {
    return NextResponse.json({ error: 'Member not found in this project.' }, { status: 404 });
  }

  const members = await getProjectMembers(projectId);
  return NextResponse.json({ members });
}

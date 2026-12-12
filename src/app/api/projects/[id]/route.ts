import { NextResponse } from 'next/server';
import { execute } from '@/lib/db';
import { requireProjectRole } from '@/lib/projects';
import { requireApiUser } from '@/lib/session';

export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/projects/[id]'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const guard = await requireProjectRole(Number(id), auth.user.userId);
  if (guard.error) return guard.error;

  return NextResponse.json({ project: guard.project });
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<'/api/projects/[id]'>
) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  const projectId = Number(id);
  const guard = await requireProjectRole(projectId, auth.user.userId, ['OWNER']);
  if (guard.error) return guard.error;

  await execute('DELETE FROM Projects WHERE ProjectID = ?', [projectId]);
  return NextResponse.json({ ok: true });
}

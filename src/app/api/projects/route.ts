import { ResultSetHeader } from 'mysql2/promise';
import { NextResponse } from 'next/server';
import { withTransaction } from '@/lib/db';
import { getUserProjects, SizeUnit } from '@/lib/projects';
import { requireApiUser } from '@/lib/session';

export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const projects = await getUserProjects(auth.user.userId);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const projectName = typeof body?.projectName === 'string' ? body.projectName.trim() : '';
  const description = typeof body?.description === 'string' && body.description.trim()
    ? body.description.trim()
    : null;
  const sizeUnit: SizeUnit = body?.sizeUnit === 'POINTS' ? 'POINTS' : 'HOURS';

  if (!projectName) {
    return NextResponse.json({ error: 'Project name is required.' }, { status: 400 });
  }

  const projectId = await withTransaction(async (conn) => {
    const [projRes] = await conn.execute<ResultSetHeader>(
      'INSERT INTO Projects (ProjectName, Description, SizeUnit, CreatedBy) VALUES (?, ?, ?, ?)',
      [projectName, description, sizeUnit, auth.user.userId]
    );
    const newProjectId = projRes.insertId;

    await conn.execute(
      "INSERT INTO ProjectMembers (ProjectID, UserID, MemberRole) VALUES (?, ?, 'OWNER')",
      [newProjectId, auth.user.userId]
    );
    await conn.execute(
      'INSERT INTO Baselines (ProjectID, IsLocked, TotalSize) VALUES (?, 0, 0.00)',
      [newProjectId]
    );
    await conn.execute(
      'INSERT INTO Thresholds (ProjectID, CautionPercent, DangerPercent) VALUES (?, 10.00, 20.00)',
      [newProjectId]
    );

    return newProjectId;
  });

  return NextResponse.json({ projectId }, { status: 201 });
}

import { RowDataPacket } from 'mysql2/promise';
import { NextResponse } from 'next/server';
import { query } from './db';

export type MemberRole = 'OWNER' | 'MEMBER' | 'ADVISER';
export type SizeUnit = 'HOURS' | 'POINTS';

export interface ProjectSummary extends RowDataPacket {
  ProjectID: number;
  ProjectName: string;
  Description: string | null;
  SizeUnit: SizeUnit;
  MemberRole: MemberRole;
  CreatedBy: number;
  CreatedAt: string;
  BaselineID: number | null;
  IsLocked: number;
  TotalSize: string;
}

export interface ProjectMemberRow extends RowDataPacket {
  UserID: number;
  FullName: string;
  Email: string;
  MemberRole: MemberRole;
  JoinedAt: string;
}

export async function getUserProjects(userId: number): Promise<ProjectSummary[]> {
  return query<ProjectSummary[]>(
    `SELECT
       p.ProjectID,
       p.ProjectName,
       p.Description,
       p.SizeUnit,
       pm.MemberRole,
       p.CreatedBy,
       p.CreatedAt,
       b.BaselineID,
       COALESCE(b.IsLocked, 0) AS IsLocked,
       COALESCE(b.TotalSize, 0.00) AS TotalSize
     FROM ProjectMembers pm
     JOIN Projects p ON p.ProjectID = pm.ProjectID
     LEFT JOIN Baselines b ON b.ProjectID = p.ProjectID
     WHERE pm.UserID = ?
     ORDER BY p.CreatedAt DESC, p.ProjectID DESC`,
    [userId]
  );
}

export async function getProjectMembership(
  projectId: number,
  userId: number
): Promise<ProjectSummary | null> {
  const rows = await query<ProjectSummary[]>(
    `SELECT
       p.ProjectID,
       p.ProjectName,
       p.Description,
       p.SizeUnit,
       pm.MemberRole,
       p.CreatedBy,
       p.CreatedAt,
       b.BaselineID,
       COALESCE(b.IsLocked, 0) AS IsLocked,
       COALESCE(b.TotalSize, 0.00) AS TotalSize
     FROM ProjectMembers pm
     JOIN Projects p ON p.ProjectID = pm.ProjectID
     LEFT JOIN Baselines b ON b.ProjectID = p.ProjectID
     WHERE pm.ProjectID = ? AND pm.UserID = ?
     LIMIT 1`,
    [projectId, userId]
  );
  return rows[0] ?? null;
}

export async function requireProjectRole(
  projectId: number,
  userId: number,
  allowedRoles?: MemberRole[]
): Promise<
  { project: ProjectSummary; error?: never } | { project?: never; error: NextResponse }
> {
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return { error: NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 }) };
  }

  const project = await getProjectMembership(projectId, userId);
  if (!project) {
    return { error: NextResponse.json({ error: 'Project not found.' }, { status: 404 }) };
  }

  if (allowedRoles && !allowedRoles.includes(project.MemberRole)) {
    return {
      error: NextResponse.json(
        { error: 'Insufficient permissions for this project.' },
        { status: 403 }
      ),
    };
  }

  return { project };
}

export async function getProjectMembers(projectId: number): Promise<ProjectMemberRow[]> {
  return query<ProjectMemberRow[]>(
    `SELECT
       u.UserID,
       u.FullName,
       u.Email,
       pm.MemberRole,
       pm.JoinedAt
     FROM ProjectMembers pm
     JOIN Users u ON u.UserID = pm.UserID
     WHERE pm.ProjectID = ?
     ORDER BY FIELD(pm.MemberRole, 'OWNER', 'MEMBER', 'ADVISER'), u.FullName ASC`,
    [projectId]
  );
}

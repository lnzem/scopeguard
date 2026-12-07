# ScopeGuard — Agent Brief

Web tool that locks a project baseline, compares the live task list to it, computes one scope-growth %, and warns at caution/danger limits. Course: COMP 018 DBA. **The database is the graded core: keep logic in MySQL (triggers, procedures, views).**

## Working rules (save tokens)
- Plan in ≤10 lines, then code. No long explanations, no recaps.
- Edit with small diffs. Never rewrite whole files. Don't re-read files you just wrote.
- Don't refactor, add libraries, or add features not listed here.
- One milestone per task. Stop and wait after each.
- Ask only if blocked; otherwise pick the simplest option and note it in one line.

## Stack (Vercel-compatible)
- Next.js (App Router) + TypeScript + Tailwind + Recharts
- `mysql2` (small pool, `connectionLimit: 3`, SSL on), raw SQL only, no ORM
- Auth: `bcryptjs` + `iron-session` (cookie). Email: Resend.
- DB: external MySQL with triggers/procedures support (Aiven free MySQL or Railway). **Not** PlanetScale/TiDB (no triggers/procs).
- Env: `DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `APP_URL`
- Deploy: push to GitHub → import in Vercel → set env vars.

## Structure
```
db/schema.sql      tables
db/logic.sql       triggers, procs, view
db/seed.sql        sample data
scripts/migrate.ts runs .sql files, splits statements itself (mysql2 can't parse DELIMITER)
src/lib/db.ts      pool + query helper
src/app/api/...    route handlers (call procs; no business logic in JS)
src/app/(app)/...  pages: login, projects, project/[id] (baseline, tasks, dashboard, changes, settings)
```

## Schema (MySQL 8, InnoDB, utf8mb4) — PK underlined by `*`
- **Users**(UserID*, FullName, Email UNIQUE, PasswordHash, CreatedAt)
- **Projects**(ProjectID*, ProjectName, Description NULL, SizeUnit ENUM HOURS|POINTS, CreatedBy→Users, CreatedAt)
- **ProjectMembers**(ProjectID*, UserID*, MemberRole ENUM OWNER|MEMBER|ADVISER, JoinedAt) — FK Projects ON DELETE CASCADE
- **Baselines**(BaselineID*, ProjectID UNIQUE→Projects, IsLocked, LockedBy→Users NULL, LockedAt NULL, TotalSize DEC(10,2)) — CHECK: IsLocked=0 OR (LockedBy AND LockedAt NOT NULL)
- **BaselineTasks**(BaselineTaskID*, BaselineID→Baselines, TaskCode, TaskName, EstimatedSize DEC(8,2)>0) — UNIQUE(BaselineID,TaskCode)
- **CurrentTasks**(TaskID*, ProjectID→Projects, BaselineTaskID UNIQUE NULL→BaselineTasks, TaskCode, TaskName, EstimatedSize>0, IsRemoved, LastEditedBy→Users, UpdatedAt auto) — UNIQUE(ProjectID,TaskCode). NULL BaselineTaskID = added after lock.
- **ChangeLog**(ChangeID*, ProjectID, TaskID→CurrentTasks, ChangeType ENUM ADDED|ENLARGED|REDUCED|REMOVED, OldSize NULL, NewSize>=0, SizeDelta, ChangedBy→Users, ChangedAt)
- **GrowthSnapshots**(SnapshotID*, ProjectID, BaselineSize>0, AddedSize, EnlargedSize, GrowthPercent DEC(6,2), AlertLevel ENUM NORMAL|CAUTION|DANGER, ComputedAt) — intentional denormalized history
- **Thresholds**(ThresholdID*, ProjectID UNIQUE, CautionPercent>0 default 10, DangerPercent>Caution default 20)
- **Warnings**(WarningID*, ProjectID, SnapshotID→GrowthSnapshots, AlertLevel ENUM CAUTION|DANGER, Message VARCHAR(255), IsRead, EmailSent, CreatedAt)

Use `ON DELETE CASCADE` on child→Projects FKs; `RESTRICT`/default on Users FKs.

## DB logic (write in `db/logic.sql`)
- **Trigger** `trg_bt_before_update` / `trg_bt_before_delete` on BaselineTasks: if parent Baselines.IsLocked=1 → `SIGNAL SQLSTATE '45000'` ("Cannot edit/delete tasks of a locked baseline.")
- **Trigger** `trg_ct_after_insert`: if NEW.BaselineTaskID IS NULL → ChangeLog ADDED (Old NULL, New=Delta=size)
- **Trigger** `trg_ct_after_update`: IsRemoved 0→1 → REMOVED (New 0, Delta −old); else size changed → ENLARGED/REDUCED, Delta=New−Old
- **Proc** `sp_LockBaseline(p_BaselineID, p_UserID)`: transaction + EXIT HANDLER rollback/RESIGNAL; `SELECT … FOR UPDATE` baseline; error if missing/already locked; set TotalSize=SUM(BaselineTasks); copy BaselineTasks→CurrentTasks (LastEditedBy=p_UserID); set IsLocked/LockedBy/LockedAt. (Note: copy inserts have BaselineTaskID set, so the insert trigger logs nothing.)
- **Proc** `sp_ComputeGrowth(p_ProjectID)`: base=locked TotalSize (error if none/≤0); Added=SUM(size) of CurrentTasks where BaselineTaskID IS NULL AND IsRemoved=0; Enlarged=SUM(GREATEST(cur−base,0)) over matched, non-removed; Growth=ROUND((Added+Enlarged)/base*100,2); level from Thresholds (>=Danger→DANGER, >=Caution→CAUTION); insert GrowthSnapshots; if level≠NORMAL insert Warnings (`'Scope growth reached X%.'`); return Growth + level. Removed/reduced do **not** lower score.
- **View** `vw_LatestGrowth`: per project, latest snapshot joined with ProjectName (no Users columns).

## API → DB mapping
| Action | Call |
|---|---|
| Register / login | INSERT Users / SELECT by email + bcrypt compare |
| Create project | INSERT Projects + ProjectMembers(OWNER) + Baselines + Thresholds (one transaction) |
| Add baseline task / CSV import | INSERT BaselineTasks (only while unlocked; parse CSV in JS: TaskCode,TaskName,EstimatedSize) |
| Lock | `CALL sp_LockBaseline(?,?)` then `CALL sp_ComputeGrowth(?)` |
| Add/resize/remove task | INSERT / UPDATE CurrentTasks (set LastEditedBy; resize inside txn with `FOR UPDATE`), then `CALL sp_ComputeGrowth(?)`; removal = `IsRemoved=1`, never DELETE |
| Dashboard | `vw_LatestGrowth`, GrowthSnapshots history, top ChangeLog by SizeDelta DESC (JOIN CurrentTasks, Users) |
| Limits | UPDATE Thresholds (validate Danger>Caution) |
| Email | after compute, for new Warnings with EmailSent=0 → Resend to project members → set EmailSent=1 |
| Export | change history as CSV download (ChangeLog JOIN CurrentTasks JOIN Users) |

Roles: OWNER (lock, limits, members), MEMBER (edit tasks), ADVISER (read-only).

## Milestones (do in order; stop after each)
1. Scaffold Next.js, `db.ts`, `migrate.ts`, `schema.sql` + `logic.sql` + `seed.sql`; run migration; verify trigger blocks edit of locked baseline task.
2. Auth + projects + members.
3. Baseline entry, CSV import, lock.
4. Current task CRUD + change log.
5. Growth compute, dashboard (trend line chart, top changes, alert badge), limits form.
6. In-app warnings (bell, mark read) + email.
7. Vercel deploy + README with env setup.

## Done checks
- Edit/delete locked BaselineTask → 45000 error shown in UI.
- Lock twice concurrently → second fails "already locked".
- Seed example: base 320, +24 added, +16 enlarged → 12.50% CAUTION.
- No secrets in repo; `.env.local` in `.gitignore`.

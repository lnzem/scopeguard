-- ScopeGuard Seed Data
-- Seed example: base 320, +24 added, +16 enlarged -> 12.50% CAUTION

INSERT INTO Users (UserID, FullName, Email, PasswordHash)
VALUES (
  1,
  'Demo Owner',
  'owner@scopeguard.local',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'
);

INSERT INTO Projects (ProjectID, ProjectName, Description, SizeUnit, CreatedBy)
VALUES (
  1,
  'Campus Portal Redesign',
  'COMP 018 DBA sample project demonstrating baseline lock and 12.50% CAUTION growth.',
  'HOURS',
  1
);

INSERT INTO ProjectMembers (ProjectID, UserID, MemberRole)
VALUES (1, 1, 'OWNER');

INSERT INTO Thresholds (ProjectID, CautionPercent, DangerPercent)
VALUES (1, 10.00, 20.00);

INSERT INTO Baselines (BaselineID, ProjectID, IsLocked, TotalSize)
VALUES (1, 1, 0, 0.00);

INSERT INTO BaselineTasks (BaselineID, TaskCode, TaskName, EstimatedSize) VALUES
  (1, 'SG-01', 'Authentication & Session Setup', 80.00),
  (1, 'SG-02', 'Database Schema & Triggers', 100.00),
  (1, 'SG-03', 'Dashboard & Charts UI', 80.00),
  (1, 'SG-04', 'CSV Import & Export', 60.00);

CALL sp_LockBaseline(1, 1);
CALL sp_ComputeGrowth(1);

-- Enlarge SG-02 by +16 (100 -> 116)
UPDATE CurrentTasks
SET EstimatedSize = 116.00, LastEditedBy = 1
WHERE ProjectID = 1 AND TaskCode = 'SG-02';

-- Add new task SG-05 (+24)
INSERT INTO CurrentTasks (ProjectID, BaselineTaskID, TaskCode, TaskName, EstimatedSize, IsRemoved, LastEditedBy)
VALUES (1, NULL, 'SG-05', 'Automated Email Alerts', 24.00, 0, 1);

-- Expected: (24 + 16) / 320 * 100 = 12.50% CAUTION
CALL sp_ComputeGrowth(1);

-- ScopeGuard MySQL 8 Logic (Triggers, Procedures, View)

DROP TRIGGER IF EXISTS trg_bt_before_update;
DROP TRIGGER IF EXISTS trg_bt_before_delete;
DROP TRIGGER IF EXISTS trg_ct_after_insert;
DROP TRIGGER IF EXISTS trg_ct_after_update;
DROP PROCEDURE IF EXISTS sp_LockBaseline;
DROP PROCEDURE IF EXISTS sp_ComputeGrowth;
DROP VIEW IF EXISTS vw_LatestGrowth;

DELIMITER //

CREATE TRIGGER trg_bt_before_update
BEFORE UPDATE ON BaselineTasks
FOR EACH ROW
BEGIN
  DECLARE v_locked TINYINT(1) DEFAULT 0;
  SELECT IsLocked INTO v_locked FROM Baselines WHERE BaselineID = OLD.BaselineID;
  IF v_locked = 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot edit/delete tasks of a locked baseline.';
  END IF;
END //

CREATE TRIGGER trg_bt_before_delete
BEFORE DELETE ON BaselineTasks
FOR EACH ROW
BEGIN
  DECLARE v_locked TINYINT(1) DEFAULT 0;
  SELECT IsLocked INTO v_locked FROM Baselines WHERE BaselineID = OLD.BaselineID;
  IF v_locked = 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot edit/delete tasks of a locked baseline.';
  END IF;
END //

CREATE TRIGGER trg_ct_after_insert
AFTER INSERT ON CurrentTasks
FOR EACH ROW
BEGIN
  IF NEW.BaselineTaskID IS NULL THEN
    INSERT INTO ChangeLog (ProjectID, TaskID, ChangeType, OldSize, NewSize, SizeDelta, ChangedBy)
    VALUES (NEW.ProjectID, NEW.TaskID, 'ADDED', NULL, NEW.EstimatedSize, NEW.EstimatedSize, NEW.LastEditedBy);
  END IF;
END //

CREATE TRIGGER trg_ct_after_update
AFTER UPDATE ON CurrentTasks
FOR EACH ROW
BEGIN
  IF OLD.IsRemoved = 0 AND NEW.IsRemoved = 1 THEN
    INSERT INTO ChangeLog (ProjectID, TaskID, ChangeType, OldSize, NewSize, SizeDelta, ChangedBy)
    VALUES (NEW.ProjectID, NEW.TaskID, 'REMOVED', OLD.EstimatedSize, 0.00, -OLD.EstimatedSize, NEW.LastEditedBy);
  ELSEIF NEW.IsRemoved = 0 AND NEW.EstimatedSize <> OLD.EstimatedSize THEN
    INSERT INTO ChangeLog (ProjectID, TaskID, ChangeType, OldSize, NewSize, SizeDelta, ChangedBy)
    VALUES (
      NEW.ProjectID,
      NEW.TaskID,
      IF(NEW.EstimatedSize > OLD.EstimatedSize, 'ENLARGED', 'REDUCED'),
      OLD.EstimatedSize,
      NEW.EstimatedSize,
      NEW.EstimatedSize - OLD.EstimatedSize,
      NEW.LastEditedBy
    );
  END IF;
END //

CREATE PROCEDURE sp_LockBaseline(IN p_BaselineID INT, IN p_UserID INT)
BEGIN
  DECLARE v_ProjectID INT DEFAULT NULL;
  DECLARE v_IsLocked TINYINT(1) DEFAULT NULL;
  DECLARE v_TotalSize DECIMAL(10, 2) DEFAULT 0.00;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT ProjectID, IsLocked
  INTO v_ProjectID, v_IsLocked
  FROM Baselines
  WHERE BaselineID = p_BaselineID
  FOR UPDATE;

  IF v_ProjectID IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baseline not found.';
  END IF;

  IF v_IsLocked = 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baseline is already locked.';
  END IF;

  SELECT COALESCE(SUM(EstimatedSize), 0.00)
  INTO v_TotalSize
  FROM BaselineTasks
  WHERE BaselineID = p_BaselineID;

  IF v_TotalSize <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot lock an empty baseline.';
  END IF;

  INSERT INTO CurrentTasks (ProjectID, BaselineTaskID, TaskCode, TaskName, EstimatedSize, IsRemoved, LastEditedBy)
  SELECT v_ProjectID, BaselineTaskID, TaskCode, TaskName, EstimatedSize, 0, p_UserID
  FROM BaselineTasks
  WHERE BaselineID = p_BaselineID;

  UPDATE Baselines
  SET IsLocked = 1,
      LockedBy = p_UserID,
      LockedAt = NOW(),
      TotalSize = v_TotalSize
  WHERE BaselineID = p_BaselineID;

  COMMIT;
END //

CREATE PROCEDURE sp_ComputeGrowth(IN p_ProjectID INT)
BEGIN
  DECLARE v_BaseSize DECIMAL(10, 2) DEFAULT NULL;
  DECLARE v_IsLocked TINYINT(1) DEFAULT NULL;
  DECLARE v_AddedSize DECIMAL(10, 2) DEFAULT 0.00;
  DECLARE v_EnlargedSize DECIMAL(10, 2) DEFAULT 0.00;
  DECLARE v_GrowthPercent DECIMAL(6, 2) DEFAULT 0.00;
  DECLARE v_Caution DECIMAL(5, 2) DEFAULT 10.00;
  DECLARE v_Danger DECIMAL(5, 2) DEFAULT 20.00;
  DECLARE v_AlertLevel VARCHAR(10) DEFAULT 'NORMAL';
  DECLARE v_SnapshotID INT DEFAULT NULL;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT TotalSize, IsLocked
  INTO v_BaseSize, v_IsLocked
  FROM Baselines
  WHERE ProjectID = p_ProjectID;

  IF v_IsLocked IS NULL OR v_IsLocked = 0 OR v_BaseSize IS NULL OR v_BaseSize <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baseline must be locked with positive TotalSize before computing growth.';
  END IF;

  SELECT COALESCE(SUM(EstimatedSize), 0.00)
  INTO v_AddedSize
  FROM CurrentTasks
  WHERE ProjectID = p_ProjectID
    AND BaselineTaskID IS NULL
    AND IsRemoved = 0;

  SELECT COALESCE(SUM(GREATEST(ct.EstimatedSize - bt.EstimatedSize, 0.00)), 0.00)
  INTO v_EnlargedSize
  FROM CurrentTasks ct
  JOIN BaselineTasks bt ON ct.BaselineTaskID = bt.BaselineTaskID
  WHERE ct.ProjectID = p_ProjectID
    AND ct.IsRemoved = 0;

  SET v_GrowthPercent = ROUND((v_AddedSize + v_EnlargedSize) / v_BaseSize * 100, 2);

  SELECT CautionPercent, DangerPercent
  INTO v_Caution, v_Danger
  FROM Thresholds
  WHERE ProjectID = p_ProjectID;

  IF v_GrowthPercent >= v_Danger THEN
    SET v_AlertLevel = 'DANGER';
  ELSEIF v_GrowthPercent >= v_Caution THEN
    SET v_AlertLevel = 'CAUTION';
  ELSE
    SET v_AlertLevel = 'NORMAL';
  END IF;

  INSERT INTO GrowthSnapshots (ProjectID, BaselineSize, AddedSize, EnlargedSize, GrowthPercent, AlertLevel)
  VALUES (p_ProjectID, v_BaseSize, v_AddedSize, v_EnlargedSize, v_GrowthPercent, v_AlertLevel);

  SET v_SnapshotID = LAST_INSERT_ID();

  IF v_AlertLevel <> 'NORMAL' THEN
    INSERT INTO Warnings (ProjectID, SnapshotID, AlertLevel, Message)
    VALUES (
      p_ProjectID,
      v_SnapshotID,
      v_AlertLevel,
      CONCAT('Scope growth reached ', FORMAT(v_GrowthPercent, 2), '%.')
    );
  END IF;

  COMMIT;

  SELECT v_GrowthPercent AS GrowthPercent, v_AlertLevel AS AlertLevel, v_SnapshotID AS SnapshotID;
END //

DELIMITER ;

CREATE OR REPLACE VIEW vw_LatestGrowth AS
SELECT
  p.ProjectID,
  p.ProjectName,
  p.SizeUnit,
  gs.SnapshotID,
  gs.BaselineSize,
  gs.AddedSize,
  gs.EnlargedSize,
  gs.GrowthPercent,
  gs.AlertLevel,
  gs.ComputedAt
FROM Projects p
LEFT JOIN GrowthSnapshots gs
  ON gs.SnapshotID = (
    SELECT g2.SnapshotID
    FROM GrowthSnapshots g2
    WHERE g2.ProjectID = p.ProjectID
    ORDER BY g2.ComputedAt DESC, g2.SnapshotID DESC
    LIMIT 1
  );

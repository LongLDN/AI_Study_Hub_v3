-- Legacy SQL Server only. PostgreSQL uses database/postgres/schema.sql.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF COL_LENGTH('dbo.SUBSCRIPTION_PLAN_VERSION','audience') IS NULL
    ALTER TABLE dbo.SUBSCRIPTION_PLAN_VERSION ADD audience VARCHAR(16) NULL;
IF COL_LENGTH('dbo.USER_SUBSCRIPTION','next_version_id') IS NULL
    ALTER TABLE dbo.USER_SUBSCRIPTION ADD next_version_id INT NULL;
IF COL_LENGTH('dbo.USER_SUBSCRIPTION','version_switch_on') IS NULL
    ALTER TABLE dbo.USER_SUBSCRIPTION ADD version_switch_on DATE NULL;
IF COL_LENGTH('dbo.USER_SUBSCRIPTION','version_admin_id') IS NULL
    ALTER TABLE dbo.USER_SUBSCRIPTION ADD version_admin_id INT NULL;
IF OBJECT_ID('dbo.PLAN_VERSION_POLICY','U') IS NULL
    CREATE TABLE dbo.PLAN_VERSION_POLICY (
        version_id INT NOT NULL REFERENCES dbo.SUBSCRIPTION_PLAN_VERSION(version_id) ON DELETE CASCADE,
        audience VARCHAR(16) NOT NULL CHECK (audience IN ('NEW','EXPIRED','CURRENT')),
        apply_when VARCHAR(16) NOT NULL,
        admin_id INT NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY(version_id, audience),
        CHECK ((audience='NEW' AND apply_when='SIGNUP')
            OR (audience='EXPIRED' AND apply_when='RENEWAL')
            OR (audience='CURRENT' AND apply_when IN ('NOW','AFTER_EXPIRY')))
    );
IF OBJECT_ID('dbo.PLAN_VERSION_MIGRATION_LOG','U') IS NULL
BEGIN
    CREATE TABLE dbo.PLAN_VERSION_MIGRATION_LOG (
        migration_id BIGINT IDENTITY PRIMARY KEY,
        subscription_id INT NOT NULL,
        user_id INT NOT NULL,
        old_version_id INT NULL,
        new_version_id INT NOT NULL,
        admin_id INT NULL,
        reason VARCHAR(24) NOT NULL,
        changed_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
    );
    CREATE INDEX IX_plan_migration_version ON dbo.PLAN_VERSION_MIGRATION_LOG(new_version_id, changed_at);
END;
IF OBJECT_ID('dbo.SIGNUP_PLAN','U') IS NULL
    CREATE TABLE dbo.SIGNUP_PLAN (
        setting_id TINYINT PRIMARY KEY CHECK (setting_id = 1),
        plan_id INT NOT NULL REFERENCES dbo.SUBSCRIPTION_PLAN(plan_id)
    );
IF NOT EXISTS (SELECT 1 FROM dbo.SIGNUP_PLAN)
    INSERT INTO dbo.SIGNUP_PLAN (setting_id, plan_id)
    SELECT TOP 1 1, plan_id FROM dbo.SUBSCRIPTION_PLAN WHERE UPPER(plan_name)='BASIC';
COMMIT TRANSACTION;

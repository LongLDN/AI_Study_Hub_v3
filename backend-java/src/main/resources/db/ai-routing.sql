-- Legacy SQL Server only. PostgreSQL uses database/postgres/schema.sql.
-- Stores the entire AI provider/model/task configuration in one JSON row (config_id = 1).
-- API credentials stay AES-GCM encrypted in encrypted_keys and are referenced from
-- request.headers via {secret:<name>}.

-- 1. Preserve legacy 16-column AI_PROVIDER_CONFIG rows before replacing the table.
IF OBJECT_ID(N'dbo.AI_PROVIDER_CONFIG', N'U') IS NOT NULL
   AND COL_LENGTH('dbo.AI_PROVIDER_CONFIG', 'config_json') IS NULL
   AND OBJECT_ID(N'dbo.AI_PROVIDER_CONFIG_LEGACY', N'U') IS NULL
BEGIN
    EXEC sp_rename N'dbo.AI_PROVIDER_CONFIG', N'AI_PROVIDER_CONFIG_LEGACY';
END

-- 2. Single-row JSON configuration table (optimistic lock via revision counter, no history rows).
IF OBJECT_ID(N'dbo.AI_PROVIDER_CONFIG', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_PROVIDER_CONFIG (
        config_id INT NOT NULL,
        revision BIGINT NOT NULL CONSTRAINT DF_AI_PROVIDER_CONFIG_JSON_revision DEFAULT 1,
        config_json NVARCHAR(MAX) NOT NULL,
        encrypted_keys NVARCHAR(MAX) NOT NULL,
        updated_by INT NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_AI_PROVIDER_CONFIG_JSON_updated_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_AI_PROVIDER_CONFIG_JSON PRIMARY KEY CLUSTERED (config_id),
        CONSTRAINT CK_AI_PROVIDER_CONFIG_SINGLE_ROW CHECK (config_id = 1),
        CONSTRAINT CK_AI_PROVIDER_CONFIG_JSON_valid CHECK (ISJSON(config_json) = 1),
        CONSTRAINT CK_AI_PROVIDER_CONFIG_KEYS_valid CHECK (ISJSON(encrypted_keys) = 1),
        CONSTRAINT FK_AI_PROVIDER_CONFIG_JSON_USER FOREIGN KEY (updated_by) REFERENCES dbo.[USER](user_id)
    );
END

-- 3. Per-student AI Tutor model preference.
IF OBJECT_ID(N'dbo.AI_USER_MODEL', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_USER_MODEL (
        user_id INT NOT NULL PRIMARY KEY,
        model_ref NVARCHAR(127) NOT NULL,
        updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END

-- 4. Drop deprecated multi-table history/split tables only when they have no rows.
IF OBJECT_ID(N'dbo.AI_ROUTING_REVISION', N'U') IS NOT NULL
BEGIN
    DECLARE @hasHistory INT = 0;
    EXEC sp_executesql N'SELECT @out = CASE WHEN EXISTS (SELECT 1 FROM dbo.AI_ROUTING_REVISION) THEN 1 ELSE 0 END',
        N'@out INT OUTPUT', @out = @hasHistory OUTPUT;

    IF @hasHistory = 0
    BEGIN
        IF OBJECT_ID(N'dbo.AI_MODEL_CONFIG', N'U') IS NOT NULL
            DROP TABLE dbo.AI_MODEL_CONFIG;
        IF OBJECT_ID(N'dbo.AI_TASK_MODEL', N'U') IS NOT NULL
            DROP TABLE dbo.AI_TASK_MODEL;
        DROP TABLE dbo.AI_ROUTING_REVISION;
    END
END

-- 5. Ensure usage log columns fit custom provider aliases and model IDs.
IF COL_LENGTH('dbo.AI_USAGE_LOG', 'provider') BETWEEN 1 AND 125
    ALTER TABLE dbo.AI_USAGE_LOG ALTER COLUMN provider NVARCHAR(63) NULL;
IF COL_LENGTH('dbo.AI_USAGE_LOG', 'model_name') BETWEEN 1 AND 511
    ALTER TABLE dbo.AI_USAGE_LOG ALTER COLUMN model_name NVARCHAR(256) NULL;

/*==============================================================================
  AI_StudyHub - Full Database Schema Script
  =========================================
  Database Engine: Microsoft SQL Server (2016+)
  Target Database: AI_StudyHub

  This script creates the complete database schema for AI Study Hub, including:
    - User Authentication, Roles, and Verification Tokens
    - Subscription Plans, Pricing Versions, and Payment Tracking
    - Academic Hierarchy (Majors, Semesters, Subjects, Multi-Semester Subject Mapping)
    - Document Library, Access Sharing, Bookmarking, and Reading Progress
    - AI Summaries, Moderation, and Interactive Chat Messages
    - Practice Tests, Question Review Queue, Quiz Results, and Flashcards
    - System Announcements, User Activity Logs, and Reports
    - Seed Accounts (Pre-verified Administrator and Student)

  How to execute:
    - Via SQL Server Management Studio (SSMS): Open and Execute.
    - Via sqlcmd CLI:
        sqlcmd -S localhost -E -I -f 65001 -i AI_Study_Hub_full.sql
==============================================================================*/

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- -----------------------------------------------------------------------------
-- 1. Database Initialization
-- -----------------------------------------------------------------------------
USE master;
GO

IF DB_ID(N'AI_StudyHub') IS NULL
BEGIN
    CREATE DATABASE AI_StudyHub;
END
GO

USE AI_StudyHub;
GO

-- -----------------------------------------------------------------------------
-- 2. Role & Access Control
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ROLE', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ROLE
    (
        role_id     INT IDENTITY(1,1) NOT NULL,
        role_name   NVARCHAR(50) NOT NULL,
        description NVARCHAR(255) NULL,
        created_at  DATETIME NOT NULL CONSTRAINT DF_ROLE_created_at DEFAULT GETDATE(),
        updated_at  DATETIME NULL,
        CONSTRAINT PK_ROLE PRIMARY KEY (role_id),
        CONSTRAINT UQ_ROLE_role_name UNIQUE (role_name)
    );

    SET IDENTITY_INSERT dbo.ROLE ON;
    INSERT INTO dbo.ROLE (role_id, role_name, description, created_at)
    VALUES
        (1, N'Student', N'Standard authenticated student role with access to study features.', GETDATE()),
        (2, N'Admin', N'System administrator with access to admin dashboard and management tools.', GETDATE());
    SET IDENTITY_INSERT dbo.ROLE OFF;
END
GO

-- -----------------------------------------------------------------------------
-- 3. Academic Hierarchy (Major, Semester, Subject)
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.MAJOR', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.MAJOR
    (
        major_id    INT IDENTITY(1,1) NOT NULL,
        major_code  NVARCHAR(20) NULL,
        major_name  NVARCHAR(255) NOT NULL,
        description NVARCHAR(1000) NULL,
        is_active   BIT NOT NULL CONSTRAINT DF_MAJOR_is_active DEFAULT 1,
        created_at  DATETIME NOT NULL CONSTRAINT DF_MAJOR_created_at DEFAULT GETDATE(),
        updated_at  DATETIME NULL,
        CONSTRAINT PK_MAJOR PRIMARY KEY (major_id),
        CONSTRAINT UQ_MAJOR_major_name UNIQUE (major_name)
    );
END
GO

IF OBJECT_ID(N'dbo.SEMESTER', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SEMESTER
    (
        semester_id   INT IDENTITY(1,1) NOT NULL,
        major_id      INT NULL,
        semester_name NVARCHAR(100) NOT NULL,
        description   NVARCHAR(1000) NULL,
        is_active     BIT NOT NULL CONSTRAINT DF_SEMESTER_is_active DEFAULT 1,
        created_at    DATETIME NOT NULL CONSTRAINT DF_SEMESTER_created_at DEFAULT GETDATE(),
        updated_at    DATETIME NULL,
        CONSTRAINT PK_SEMESTER PRIMARY KEY (semester_id),
        CONSTRAINT FK_SEMESTER_MAJOR FOREIGN KEY (major_id) REFERENCES dbo.MAJOR(major_id)
    );
END
GO

IF OBJECT_ID(N'dbo.SUBJECT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SUBJECT
    (
        subject_id          INT IDENTITY(1,1) NOT NULL,
        semester_id         INT NOT NULL,
        subject_code        NVARCHAR(50) NOT NULL,
        subject_name        NVARCHAR(255) NOT NULL,
        subject_description NVARCHAR(2000) NULL,
        is_active           BIT NOT NULL CONSTRAINT DF_SUBJECT_is_active DEFAULT 1,
        created_at          DATETIME NOT NULL CONSTRAINT DF_SUBJECT_created_at DEFAULT GETDATE(),
        updated_at          DATETIME NULL,
        CONSTRAINT PK_SUBJECT PRIMARY KEY (subject_id),
        CONSTRAINT UQ_SUBJECT_code UNIQUE (subject_code),
        CONSTRAINT FK_SUBJECT_SEMESTER FOREIGN KEY (semester_id) REFERENCES dbo.SEMESTER(semester_id)
    );
END
GO

IF OBJECT_ID(N'dbo.SEMESTER_SUBJECT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SEMESTER_SUBJECT
    (
        semester_id INT NOT NULL,
        subject_id  INT NOT NULL,
        CONSTRAINT PK_SEMESTER_SUBJECT PRIMARY KEY (semester_id, subject_id),
        CONSTRAINT FK_SEMESTER_SUBJECT_SEMESTER FOREIGN KEY (semester_id) REFERENCES dbo.SEMESTER(semester_id),
        CONSTRAINT FK_SEMESTER_SUBJECT_SUBJECT FOREIGN KEY (subject_id) REFERENCES dbo.SUBJECT(subject_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 4. User Accounts & Subscriptions
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.SUBSCRIPTION_PLAN', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SUBSCRIPTION_PLAN
    (
        plan_id    INT IDENTITY(1,1) NOT NULL,
        plan_name  NVARCHAR(100) NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_SUBSCRIPTION_PLAN_created_at DEFAULT SYSDATETIME(),
        CONSTRAINT PK_SUBSCRIPTION_PLAN PRIMARY KEY (plan_id),
        CONSTRAINT UQ_SUBSCRIPTION_PLAN_name UNIQUE (plan_name)
    );

    SET IDENTITY_INSERT dbo.SUBSCRIPTION_PLAN ON;
    INSERT INTO dbo.SUBSCRIPTION_PLAN (plan_id, plan_name, created_at)
    VALUES
        (1, N'Basic', SYSDATETIME()),
        (2, N'Plus', SYSDATETIME()),
        (3, N'Pro', SYSDATETIME());
    SET IDENTITY_INSERT dbo.SUBSCRIPTION_PLAN OFF;
END
GO

IF OBJECT_ID(N'dbo.SUBSCRIPTION_PLAN_VERSION', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SUBSCRIPTION_PLAN_VERSION
    (
        version_id               INT IDENTITY(1,1) NOT NULL,
        plan_id                  INT NOT NULL,
        version_no               INT NOT NULL,
        price                    DECIMAL(12,2) NOT NULL,
        monthly_discount_percent DECIMAL(5,2) NOT NULL CONSTRAINT DF_PLAN_VERSION_monthly_discount DEFAULT 0,
        yearly_discount_percent  DECIMAL(5,2) NOT NULL CONSTRAINT DF_PLAN_VERSION_yearly_discount DEFAULT 0,
        duration_month           INT NOT NULL,
        max_storage              INT NOT NULL,
        max_quiz_per_month       INT NOT NULL,
        features_json            NVARCHAR(MAX) NULL,
        effective_from           DATETIME2 NOT NULL,
        effective_to             DATETIME2 NULL,
        is_active                BIT NOT NULL CONSTRAINT DF_PLAN_VERSION_active DEFAULT 1,
        created_at               DATETIME2 NOT NULL CONSTRAINT DF_PLAN_VERSION_created DEFAULT SYSDATETIME(),
        CONSTRAINT PK_SUBSCRIPTION_PLAN_VERSION PRIMARY KEY (version_id),
        CONSTRAINT UQ_SUBSCRIPTION_PLAN_VERSION UNIQUE (plan_id, version_no),
        CONSTRAINT FK_PLAN_VERSION_PLAN FOREIGN KEY (plan_id) REFERENCES dbo.SUBSCRIPTION_PLAN(plan_id)
    );

    SET IDENTITY_INSERT dbo.SUBSCRIPTION_PLAN_VERSION ON;
    INSERT INTO dbo.SUBSCRIPTION_PLAN_VERSION
    (
        version_id, plan_id, version_no, price, monthly_discount_percent,
        yearly_discount_percent, duration_month, max_storage, max_quiz_per_month,
        features_json, effective_from, effective_to, is_active, created_at
    )
    VALUES
        (1, 1, 1, 0, 0, 0, 1, 100, 10, N'{"ai_tutor":true,"ocr":false,"priority_support":false}', SYSDATETIME(), NULL, 1, SYSDATETIME()),
        (2, 2, 1, 59000, 0, 15, 1, 1024, 50, N'{"ai_tutor":true,"ocr":true,"priority_support":false}', SYSDATETIME(), NULL, 1, SYSDATETIME()),
        (3, 3, 1, 99000, 0, 20, 1, 5120, 200, N'{"ai_tutor":true,"ocr":true,"priority_support":true}', SYSDATETIME(), NULL, 1, SYSDATETIME());
    SET IDENTITY_INSERT dbo.SUBSCRIPTION_PLAN_VERSION OFF;
END
GO

IF OBJECT_ID(N'dbo.[USER]', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.[USER]
    (
        user_id       INT IDENTITY(1,1) NOT NULL,
        role_id       INT NOT NULL,
        full_name     NVARCHAR(100) NOT NULL,
        email         NVARCHAR(150) NOT NULL,
        password_hash NVARCHAR(255) NOT NULL,
        avatar_url    NVARCHAR(500) NULL,
        status        NVARCHAR(30) NOT NULL CONSTRAINT DF_USER_status DEFAULT N'Active',
        is_verified   BIT NOT NULL CONSTRAINT DF_USER_is_verified DEFAULT 1,
        verified_at   DATETIME2 NULL,
        created_at    DATETIME NOT NULL CONSTRAINT DF_USER_created_at DEFAULT GETDATE(),
        updated_at    DATETIME NULL,
        last_login    DATETIME NULL,
        major_id      INT NULL,
        CONSTRAINT PK_USER PRIMARY KEY (user_id),
        CONSTRAINT UQ_USER_email UNIQUE (email),
        CONSTRAINT FK_USER_ROLE FOREIGN KEY (role_id) REFERENCES dbo.ROLE(role_id),
        CONSTRAINT FK_USER_MAJOR FOREIGN KEY (major_id) REFERENCES dbo.MAJOR(major_id)
    );
END
GO

IF OBJECT_ID(N'dbo.USER_SUBSCRIPTION', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.USER_SUBSCRIPTION
    (
        subscription_id INT IDENTITY(1,1) NOT NULL,
        user_id         INT NOT NULL,
        plan_id         INT NOT NULL,
        version_id      INT NULL,
        start_date      DATE NOT NULL,
        end_date        DATE NOT NULL,
        status          NVARCHAR(30) NOT NULL,
        renewal_policy  NVARCHAR(20) NOT NULL CONSTRAINT DF_USER_SUBSCRIPTION_renewal DEFAULT N'KEEP_VERSION',
        CONSTRAINT PK_USER_SUBSCRIPTION PRIMARY KEY (subscription_id),
        CONSTRAINT FK_USER_SUBSCRIPTION_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_USER_SUBSCRIPTION_PLAN FOREIGN KEY (plan_id) REFERENCES dbo.SUBSCRIPTION_PLAN(plan_id),
        CONSTRAINT FK_USER_SUBSCRIPTION_VERSION FOREIGN KEY (version_id) REFERENCES dbo.SUBSCRIPTION_PLAN_VERSION(version_id)
    );
END
GO

IF OBJECT_ID(N'dbo.PAYMENT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PAYMENT
    (
        payment_id    INT IDENTITY(1,1) NOT NULL,
        user_id       INT NOT NULL,
        order_code    BIGINT NOT NULL,
        plan_code     NVARCHAR(20) NOT NULL,
        billing_cycle NVARCHAR(10) NOT NULL,
        amount        BIGINT NOT NULL,
        status        NVARCHAR(20) NOT NULL CONSTRAINT DF_PAYMENT_status DEFAULT N'PENDING',
        checkout_url  NVARCHAR(500) NULL,
        created_at    DATETIME2 NULL CONSTRAINT DF_PAYMENT_created_at DEFAULT SYSUTCDATETIME(),
        paid_at       DATETIME2 NULL,
        CONSTRAINT PK_PAYMENT PRIMARY KEY (payment_id),
        CONSTRAINT UQ_PAYMENT_order_code UNIQUE (order_code),
        CONSTRAINT FK_PAYMENT_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.PAYMENT_HISTORY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PAYMENT_HISTORY
    (
        payment_id       INT IDENTITY(1,1) NOT NULL,
        subscription_id  INT NOT NULL,
        amount           DECIMAL(12,2) NOT NULL,
        payment_method   NVARCHAR(50) NOT NULL,
        transaction_code NVARCHAR(100) NULL,
        payment_status   NVARCHAR(30) NOT NULL,
        payment_date     DATETIME NOT NULL,
        CONSTRAINT PK_PAYMENT_HISTORY PRIMARY KEY (payment_id),
        CONSTRAINT FK_PAYMENT_HISTORY_SUBSCRIPTION FOREIGN KEY (subscription_id) REFERENCES dbo.USER_SUBSCRIPTION(subscription_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 5. Document Library & Sharing
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.DOCUMENT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DOCUMENT
    (
        document_id        INT IDENTITY(1,1) NOT NULL,
        user_id            INT NOT NULL,
        subject_id         INT NOT NULL,
        title              NVARCHAR(255) NOT NULL,
        document_name      NVARCHAR(255) NULL,
        document_type      NVARCHAR(50) NULL,
        file_path          NVARCHAR(500) NOT NULL,
        storage_provider   NVARCHAR(20) NOT NULL CONSTRAINT DF_DOCUMENT_storage_provider DEFAULT N'SUPABASE',
        file_size          BIGINT NULL,
        file_hash          VARCHAR(64) NULL,
        description        NVARCHAR(1000) NULL,
        visibility_status  NVARCHAR(20) NOT NULL CONSTRAINT DF_DOCUMENT_visibility DEFAULT N'PUBLIC',
        moderation_status  NVARCHAR(20) NOT NULL CONSTRAINT DF_DOCUMENT_moderation DEFAULT N'APPROVED',
        ai_moderation_json NVARCHAR(MAX) NULL,
        created_at         DATETIME NOT NULL CONSTRAINT DF_DOCUMENT_created_at DEFAULT GETDATE(),
        updated_at         DATETIME NULL,
        CONSTRAINT PK_DOCUMENT PRIMARY KEY (document_id),
        CONSTRAINT FK_DOCUMENT_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_DOCUMENT_SUBJECT FOREIGN KEY (subject_id) REFERENCES dbo.SUBJECT(subject_id)
    );
END
GO

IF OBJECT_ID(N'dbo.DOCUMENT_SHARE', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DOCUMENT_SHARE
    (
        share_id           INT IDENTITY(1,1) NOT NULL,
        document_id        INT NOT NULL,
        user_id            INT NOT NULL,
        shared_to_user_id  INT NULL,
        permission         NVARCHAR(10) NULL,
        access_type        NVARCHAR(20) NOT NULL,
        share_token        NVARCHAR(100) NOT NULL,
        created_at         DATETIME NOT NULL CONSTRAINT DF_DOCUMENT_SHARE_created_at DEFAULT GETDATE(),
        expires_at         DATETIME NULL,
        CONSTRAINT PK_DOCUMENT_SHARE PRIMARY KEY (share_id),
        CONSTRAINT UQ_DOCUMENT_SHARE_token UNIQUE (share_token),
        CONSTRAINT FK_DOCUMENT_SHARE_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id),
        CONSTRAINT FK_DOCUMENT_SHARE_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_DOCUMENT_SHARE_TO_USER FOREIGN KEY (shared_to_user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.DOCUMENT_LIKE', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DOCUMENT_LIKE
    (
        like_id     INT IDENTITY(1,1) NOT NULL,
        document_id INT NOT NULL,
        user_id     INT NOT NULL,
        created_at  DATETIME NOT NULL CONSTRAINT DF_DOCUMENT_LIKE_created_at DEFAULT GETDATE(),
        CONSTRAINT PK_DOCUMENT_LIKE PRIMARY KEY (like_id),
        CONSTRAINT UQ_DOCUMENT_LIKE UNIQUE (document_id, user_id),
        CONSTRAINT FK_DOCUMENT_LIKE_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id),
        CONSTRAINT FK_DOCUMENT_LIKE_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.DOCUMENT_READING', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DOCUMENT_READING
    (
        reading_id       INT IDENTITY(1,1) NOT NULL,
        user_id          INT NOT NULL,
        document_id      INT NOT NULL,
        duration_seconds INT NOT NULL CONSTRAINT DF_DOC_READING_duration DEFAULT 0,
        last_read_at     DATETIME NOT NULL CONSTRAINT DF_DOC_READING_last_read DEFAULT GETDATE(),
        CONSTRAINT PK_DOCUMENT_READING PRIMARY KEY (reading_id),
        CONSTRAINT UQ_DOC_READING_USER_DOC UNIQUE (user_id, document_id),
        CONSTRAINT FK_DOC_READING_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_DOC_READING_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 6. AI Summary & Chat Services
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.AI_SUMMARY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_SUMMARY
    (
        summary_id     INT IDENTITY(1,1) NOT NULL,
        document_id    INT NOT NULL,
        user_id        INT NOT NULL,
        summary_text   NVARCHAR(MAX) NOT NULL,
        key_points     NVARCHAR(MAX) NULL,
        action_items   NVARCHAR(MAX) NULL,
        model_name     NVARCHAR(50) NULL,
        created_at     DATETIME NOT NULL CONSTRAINT DF_AI_SUMMARY_created_at DEFAULT GETDATE(),
        CONSTRAINT PK_AI_SUMMARY PRIMARY KEY (summary_id),
        CONSTRAINT FK_AI_SUMMARY_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id),
        CONSTRAINT FK_AI_SUMMARY_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.AI_CONVERSATION', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_CONVERSATION
    (
        conversation_id INT IDENTITY(1,1) NOT NULL,
        user_id         INT NOT NULL,
        document_id     INT NULL,
        title           NVARCHAR(200) NOT NULL CONSTRAINT DF_AI_CONV_title DEFAULT N'New Conversation',
        created_at      DATETIME NOT NULL CONSTRAINT DF_AI_CONV_created DEFAULT GETDATE(),
        updated_at      DATETIME NULL,
        CONSTRAINT PK_AI_CONVERSATION PRIMARY KEY (conversation_id),
        CONSTRAINT FK_AI_CONVERSATION_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_AI_CONVERSATION_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id)
    );
END
GO

IF OBJECT_ID(N'dbo.AI_MESSAGE', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_MESSAGE
    (
        message_id      INT IDENTITY(1,1) NOT NULL,
        conversation_id INT NOT NULL,
        sender_type     NVARCHAR(20) NOT NULL,
        content         NVARCHAR(MAX) NOT NULL,
        created_at      DATETIME NOT NULL CONSTRAINT DF_AI_MESSAGE_created DEFAULT GETDATE(),
        CONSTRAINT PK_AI_MESSAGE PRIMARY KEY (message_id),
        CONSTRAINT FK_AI_MESSAGE_CONVERSATION FOREIGN KEY (conversation_id) REFERENCES dbo.AI_CONVERSATION(conversation_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 7. Practice Tests, Quizzes & Flashcards
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.PRACTICE_TEST', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PRACTICE_TEST
    (
        test_id         INT IDENTITY(1,1) NOT NULL,
        user_id         INT NOT NULL,
        subject_id      INT NOT NULL,
        document_id     INT NULL,
        title           NVARCHAR(255) NOT NULL,
        description     NVARCHAR(1000) NULL,
        total_questions INT NOT NULL CONSTRAINT DF_PRACTICE_TEST_total_q DEFAULT 0,
        time_limit_mins INT NOT NULL CONSTRAINT DF_PRACTICE_TEST_time_limit DEFAULT 30,
        is_public       BIT NOT NULL CONSTRAINT DF_PRACTICE_TEST_public DEFAULT 1,
        created_at      DATETIME NOT NULL CONSTRAINT DF_PRACTICE_TEST_created DEFAULT GETDATE(),
        updated_at      DATETIME NULL,
        CONSTRAINT PK_PRACTICE_TEST PRIMARY KEY (test_id),
        CONSTRAINT FK_PRACTICE_TEST_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_PRACTICE_TEST_SUBJECT FOREIGN KEY (subject_id) REFERENCES dbo.SUBJECT(subject_id),
        CONSTRAINT FK_PRACTICE_TEST_DOCUMENT FOREIGN KEY (document_id) REFERENCES dbo.DOCUMENT(document_id)
    );
END
GO

IF OBJECT_ID(N'dbo.PRACTICE_TEST_QUESTION', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PRACTICE_TEST_QUESTION
    (
        question_id    INT IDENTITY(1,1) NOT NULL,
        test_id        INT NOT NULL,
        question_text  NVARCHAR(MAX) NOT NULL,
        option_a       NVARCHAR(500) NOT NULL,
        option_b       NVARCHAR(500) NOT NULL,
        option_c       NVARCHAR(500) NOT NULL,
        option_d       NVARCHAR(500) NOT NULL,
        correct_answer NVARCHAR(10) NOT NULL,
        explanation    NVARCHAR(MAX) NULL,
        review_status  NVARCHAR(20) NOT NULL CONSTRAINT DF_TEST_Q_status DEFAULT N'APPROVED',
        created_at     DATETIME NOT NULL CONSTRAINT DF_TEST_Q_created DEFAULT GETDATE(),
        CONSTRAINT PK_PRACTICE_TEST_QUESTION PRIMARY KEY (question_id),
        CONSTRAINT FK_TEST_QUESTION_TEST FOREIGN KEY (test_id) REFERENCES dbo.PRACTICE_TEST(test_id)
    );
END
GO

IF OBJECT_ID(N'dbo.QUIZ_RESULT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.QUIZ_RESULT
    (
        result_id        INT IDENTITY(1,1) NOT NULL,
        test_id          INT NOT NULL,
        user_id          INT NOT NULL,
        score            DECIMAL(5,2) NOT NULL,
        correct_answers  INT NOT NULL,
        total_questions  INT NOT NULL,
        duration_seconds INT NOT NULL,
        completed_at     DATETIME NOT NULL CONSTRAINT DF_QUIZ_RESULT_completed DEFAULT GETDATE(),
        CONSTRAINT PK_QUIZ_RESULT PRIMARY KEY (result_id),
        CONSTRAINT FK_QUIZ_RESULT_TEST FOREIGN KEY (test_id) REFERENCES dbo.PRACTICE_TEST(test_id),
        CONSTRAINT FK_QUIZ_RESULT_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.USER_QUIZ_ANSWER', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.USER_QUIZ_ANSWER
    (
        answer_id       INT IDENTITY(1,1) NOT NULL,
        result_id       INT NOT NULL,
        question_id     INT NOT NULL,
        selected_answer NVARCHAR(10) NOT NULL,
        is_correct      BIT NOT NULL,
        CONSTRAINT PK_USER_QUIZ_ANSWER PRIMARY KEY (answer_id),
        CONSTRAINT FK_USER_ANSWER_RESULT FOREIGN KEY (result_id) REFERENCES dbo.QUIZ_RESULT(result_id),
        CONSTRAINT FK_USER_ANSWER_QUESTION FOREIGN KEY (question_id) REFERENCES dbo.PRACTICE_TEST_QUESTION(question_id)
    );
END
GO

IF OBJECT_ID(N'dbo.FLASHCARD_SET', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FLASHCARD_SET
    (
        set_id      INT IDENTITY(1,1) NOT NULL,
        user_id     INT NOT NULL,
        subject_id  INT NOT NULL,
        title       NVARCHAR(200) NOT NULL,
        description NVARCHAR(500) NULL,
        created_at  DATETIME NOT NULL CONSTRAINT DF_FLASHCARD_SET_created DEFAULT GETDATE(),
        CONSTRAINT PK_FLASHCARD_SET PRIMARY KEY (set_id),
        CONSTRAINT FK_FLASHCARD_SET_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id),
        CONSTRAINT FK_FLASHCARD_SET_SUBJECT FOREIGN KEY (subject_id) REFERENCES dbo.SUBJECT(subject_id)
    );
END
GO

IF OBJECT_ID(N'dbo.FLASHCARD', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FLASHCARD
    (
        card_id    INT IDENTITY(1,1) NOT NULL,
        set_id     INT NOT NULL,
        front_text NVARCHAR(MAX) NOT NULL,
        back_text  NVARCHAR(MAX) NOT NULL,
        created_at DATETIME NOT NULL CONSTRAINT DF_FLASHCARD_created DEFAULT GETDATE(),
        CONSTRAINT PK_FLASHCARD PRIMARY KEY (card_id),
        CONSTRAINT FK_FLASHCARD_SET FOREIGN KEY (set_id) REFERENCES dbo.FLASHCARD_SET(set_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 8. Activity Tracking, Announcements, Reports & Tokens
-- -----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ANNOUNCEMENT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ANNOUNCEMENT
    (
        announcement_id INT IDENTITY(1,1) NOT NULL,
        title           NVARCHAR(200) NOT NULL,
        content         NVARCHAR(MAX) NOT NULL,
        priority        NVARCHAR(20) NOT NULL CONSTRAINT DF_ANNOUNCEMENT_priority DEFAULT N'NORMAL',
        is_published    BIT NOT NULL CONSTRAINT DF_ANNOUNCEMENT_published DEFAULT 1,
        created_at      DATETIME NOT NULL CONSTRAINT DF_ANNOUNCEMENT_created DEFAULT GETDATE(),
        CONSTRAINT PK_ANNOUNCEMENT PRIMARY KEY (announcement_id)
    );
END
GO

IF OBJECT_ID(N'dbo.REPORT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.REPORT
    (
        report_id    INT IDENTITY(1,1) NOT NULL,
        user_id      INT NOT NULL,
        target_type  NVARCHAR(50) NOT NULL,
        target_id    INT NOT NULL,
        reason       NVARCHAR(500) NOT NULL,
        status       NVARCHAR(20) NOT NULL CONSTRAINT DF_REPORT_status DEFAULT N'PENDING',
        created_at   DATETIME NOT NULL CONSTRAINT DF_REPORT_created DEFAULT GETDATE(),
        resolved_at  DATETIME NULL,
        CONSTRAINT PK_REPORT PRIMARY KEY (report_id),
        CONSTRAINT FK_REPORT_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.STUDY_ACTIVITY', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.STUDY_ACTIVITY
    (
        activity_id   INT IDENTITY(1,1) NOT NULL,
        user_id       INT NOT NULL,
        activity_type NVARCHAR(50) NOT NULL,
        activity_date DATE NOT NULL,
        duration_mins INT NOT NULL CONSTRAINT DF_STUDY_ACTIVITY_duration DEFAULT 0,
        CONSTRAINT PK_STUDY_ACTIVITY PRIMARY KEY (activity_id),
        CONSTRAINT FK_STUDY_ACTIVITY_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.VERIFICATION_TOKEN', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VERIFICATION_TOKEN
    (
        token_id   INT IDENTITY(1,1) NOT NULL,
        user_id    INT NOT NULL,
        token      NVARCHAR(100) NOT NULL,
        expires_at DATETIME2 NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_VERIFY_TOKEN_created DEFAULT SYSDATETIME(),
        CONSTRAINT PK_VERIFICATION_TOKEN PRIMARY KEY (token_id),
        CONSTRAINT UQ_VERIFICATION_TOKEN UNIQUE (token),
        CONSTRAINT FK_VERIFICATION_TOKEN_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

IF OBJECT_ID(N'dbo.PASSWORD_RESET_TOKEN', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PASSWORD_RESET_TOKEN
    (
        token_id   INT IDENTITY(1,1) NOT NULL,
        user_id    INT NOT NULL,
        token      NVARCHAR(100) NOT NULL,
        expires_at DATETIME2 NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_RESET_TOKEN_created DEFAULT SYSDATETIME(),
        CONSTRAINT PK_PASSWORD_RESET_TOKEN PRIMARY KEY (token_id),
        CONSTRAINT UQ_PASSWORD_RESET_TOKEN UNIQUE (token),
        CONSTRAINT FK_PASSWORD_RESET_TOKEN_USER FOREIGN KEY (user_id) REFERENCES dbo.[USER](user_id)
    );
END
GO

-- -----------------------------------------------------------------------------
-- 9. Default Pre-verified Administrator and Student Accounts
-- -----------------------------------------------------------------------------
-- Admin Account:   admin2@aistudyhub.local   / Password: Admin@123456
-- Student Account: student2@aistudyhub.local / Password: Student@123456

DECLARE @AdminRoleId INT = (SELECT TOP 1 role_id FROM dbo.ROLE WHERE role_name = N'Admin');
DECLARE @StudentRoleId INT = (SELECT TOP 1 role_id FROM dbo.ROLE WHERE role_name = N'Student');
DECLARE @BasicPlanId INT = (SELECT TOP 1 plan_id FROM dbo.SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = N'BASIC');
DECLARE @BasicVersionId INT = (SELECT TOP 1 version_id FROM dbo.SUBSCRIPTION_PLAN_VERSION WHERE plan_id = @BasicPlanId);

IF NOT EXISTS (SELECT 1 FROM dbo.[USER] WHERE email = N'admin2@aistudyhub.local')
BEGIN
    INSERT INTO dbo.[USER] (role_id, full_name, email, password_hash, avatar_url, status, is_verified, verified_at, created_at)
    VALUES
    (
        @AdminRoleId,
        N'Administrator',
        N'admin2@aistudyhub.local',
        N'$2a$10$zZ/3YjqzTDMTtlfdSyv/WOUGCURbukxNTA/ofwzaSItiv/1.dgL3K',
        NULL,
        N'Active',
        1,
        SYSDATETIME(),
        GETDATE()
    );
END
ELSE
BEGIN
    UPDATE dbo.[USER]
    SET is_verified = 1, status = N'Active', verified_at = COALESCE(verified_at, SYSDATETIME())
    WHERE email = N'admin2@aistudyhub.local';
END
GO

DECLARE @StudentRoleId INT = (SELECT TOP 1 role_id FROM dbo.ROLE WHERE role_name = N'Student');
DECLARE @BasicPlanId INT = (SELECT TOP 1 plan_id FROM dbo.SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = N'BASIC');
DECLARE @BasicVersionId INT = (SELECT TOP 1 version_id FROM dbo.SUBSCRIPTION_PLAN_VERSION WHERE plan_id = @BasicPlanId);

IF NOT EXISTS (SELECT 1 FROM dbo.[USER] WHERE email = N'student2@aistudyhub.local')
BEGIN
    INSERT INTO dbo.[USER] (role_id, full_name, email, password_hash, avatar_url, status, is_verified, verified_at, created_at)
    VALUES
    (
        @StudentRoleId,
        N'Student User',
        N'student2@aistudyhub.local',
        N'$2a$10$tZkvKkX96J6JtCgD7Q/r3O8Pky/l99R9sM4Wb8vO1O0XJ7I3yV1t.',
        NULL,
        N'Active',
        1,
        SYSDATETIME(),
        GETDATE()
    );
END
ELSE
BEGIN
    UPDATE dbo.[USER]
    SET is_verified = 1, status = N'Active', verified_at = COALESCE(verified_at, SYSDATETIME())
    WHERE email = N'student2@aistudyhub.local';
END
GO

DECLARE @BasicPlanId INT = (SELECT TOP 1 plan_id FROM dbo.SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = N'BASIC');
DECLARE @BasicVersionId INT = (SELECT TOP 1 version_id FROM dbo.SUBSCRIPTION_PLAN_VERSION WHERE plan_id = @BasicPlanId);

INSERT INTO dbo.USER_SUBSCRIPTION (user_id, plan_id, version_id, start_date, end_date, status)
SELECT u.user_id, @BasicPlanId, @BasicVersionId, CAST(GETDATE() AS DATE), DATEADD(year, 1, CAST(GETDATE() AS DATE)), N'Active'
FROM dbo.[USER] u
WHERE u.email IN (N'admin2@aistudyhub.local', N'student2@aistudyhub.local')
  AND NOT EXISTS (
      SELECT 1 FROM dbo.USER_SUBSCRIPTION us WHERE us.user_id = u.user_id
  );
GO

PRINT N'================================================================';
PRINT N'  AI_StudyHub Database Schema & Verified Accounts Initialized. ';
PRINT N'================================================================';
GO
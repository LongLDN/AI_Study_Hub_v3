-- Local demo only. Run the entire file in pgAdmin.
BEGIN;
DO $setup$
DECLARE
    basic_id integer;
BEGIN
    -- The Java backend uses fixed role IDs.
    IF EXISTS (SELECT FROM role WHERE
        (role_id=1 AND lower(role_name)<>'student') OR
        (role_id=2 AND lower(role_name)<>'admin') OR
        (lower(role_name)='student' AND role_id<>1) OR
        (lower(role_name)='admin' AND role_id<>2)) THEN
        RAISE EXCEPTION 'Unexpected role mapping. Expected Student=1 and Admin=2. Check SELECT * FROM role.';
    END IF;

    INSERT INTO role(role_id, role_name) VALUES (1,'Student'), (2,'Admin')
    ON CONFLICT (role_id) DO NOTHING;
    IF (SELECT max(role_id) FROM role) >= coalesce(pg_sequence_last_value(pg_get_serial_sequence('role','role_id')::regclass),0) THEN
        PERFORM setval(pg_get_serial_sequence('role','role_id'), max(role_id)) FROM role;
    END IF;

    -- Older schema-only installs have no registration plan.
    IF NOT EXISTS (SELECT FROM signup_plan WHERE setting_id=1) THEN
        SELECT plan_id INTO basic_id FROM subscription_plan WHERE lower(plan_name)='basic' ORDER BY plan_id LIMIT 1;
        IF basic_id IS NULL THEN
            INSERT INTO subscription_plan(plan_name,price,duration_month,max_storage,max_quiz_per_month)
            VALUES ('Basic',0,1,100,10) RETURNING plan_id INTO basic_id;
        END IF;
        IF NOT EXISTS (SELECT FROM subscription_plan_version WHERE plan_id=basic_id) THEN
            INSERT INTO subscription_plan_version(plan_id,version_no,price,duration_month,max_storage,
                max_quiz_per_month,features_json,effective_from,is_active)
            VALUES (basic_id,1,0,1,100,10,'{"ai_tutor":true,"ocr":false,"priority_support":false}',CURRENT_TIMESTAMP,true);
        END IF;
        INSERT INTO signup_plan(setting_id,plan_id)
        SELECT 1,basic_id WHERE EXISTS (SELECT FROM subscription_plan_version
            WHERE plan_id=basic_id AND is_active AND price=0);
    END IF;
END
$setup$;

WITH accounts(role_id, full_name, email, password_hash) AS (
    VALUES (2, 'Demo Admin', 'admin@aistudyhub.com',
            '$2a$10$hJUq671HfUUnW3xSuWW6Uuo8xJJEAWBRS1YSGTRbDv8jeBh9O21gW'),
           (1, 'Demo User', 'user@aistudyhub.com',
            '$2a$10$bCMYvuf/tPstVwx0yE1H9eWRTUxzWQVCBeOS/cBQlJJh6lRj/mmhC')
), created AS (
    INSERT INTO "user" (role_id, full_name, email, password_hash, status, is_verified, verified_at)
    SELECT role_id, full_name, email, password_hash, 'Active', TRUE, CURRENT_TIMESTAMP
    FROM accounts a WHERE NOT EXISTS (SELECT FROM "user" u WHERE lower(u.email)=a.email)
    ON CONFLICT DO NOTHING
    RETURNING user_id, role_id
)
INSERT INTO user_subscription(user_id,plan_id,version_id,start_date,end_date,status,renewal_policy)
SELECT c.user_id,s.plan_id,v.version_id,CURRENT_DATE,DATE '9999-12-31','Active','KEEP_VERSION'
FROM created c JOIN signup_plan s ON s.setting_id=1
JOIN subscription_plan_version v ON v.plan_id=s.plan_id AND v.is_active AND v.price=0
WHERE c.role_id=1;
COMMIT;

SELECT u.email,r.role_name FROM "user" u JOIN role r USING(role_id)
WHERE lower(u.email) IN ('admin@aistudyhub.com','user@aistudyhub.com');

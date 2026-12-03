-- Gỡ bỏ tính năng Theo dõi chuyên gia (/experts): đã có Dream 100 (/dream).
DROP TABLE IF EXISTS experts_treg_spend;
DROP TABLE IF EXISTS experts_reports;
DROP TABLE IF EXISTS experts_runs;
DROP TABLE IF EXISTS experts_posts;
DROP TABLE IF EXISTS experts_accounts;
DROP TABLE IF EXISTS experts_people;
DELETE FROM settings WHERE key LIKE 'experts.%';

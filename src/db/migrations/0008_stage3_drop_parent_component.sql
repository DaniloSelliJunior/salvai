-- Hand-edited (AGENTS.md, section 4): drizzle-kit may recreate the table to
-- drop a column with a CHECK. Here the CHECK belongs to the column itself
-- (added with it in 0006), so SQLite drops both and touches nothing else.
-- Final schema = 0008 snapshot.
ALTER TABLE `assessments` DROP COLUMN `parent_component_id`;

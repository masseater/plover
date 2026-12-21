CREATE TABLE `plover_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`timestamp` text NOT NULL,
	`trace_id` text NOT NULL,
	`actor` text NOT NULL,
	`command` text NOT NULL,
	`args` text NOT NULL,
	`outcome` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plover_deletion_receipts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`subject_digest` text NOT NULL,
	`requested_at` integer NOT NULL,
	`erased_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plover_erasures` (
	`subject` text PRIMARY KEY,
	`requested_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER `plover_audit_log_no_update` BEFORE UPDATE ON `plover_audit_log` BEGIN SELECT RAISE(ABORT, 'plover_audit_log is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `plover_audit_log_no_delete` BEFORE DELETE ON `plover_audit_log` BEGIN SELECT RAISE(ABORT, 'plover_audit_log is append-only'); END;

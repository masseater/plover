CREATE TABLE `plover_once` (
	`mark` text PRIMARY KEY,
	`holder` text NOT NULL,
	`record` text,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `plover_outbox` ADD `message_id` text;--> statement-breakpoint
ALTER TABLE `plover_outbox` ADD `claimed_until` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `plover_outbox` ADD `claimed_by` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `plover_once_expires_at_idx` ON `plover_once` (`expires_at`);
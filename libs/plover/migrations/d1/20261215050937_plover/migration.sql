CREATE TABLE `plover_flow_steps` (
	`flow` text NOT NULL,
	`subject` text NOT NULL,
	`step` integer NOT NULL,
	CONSTRAINT `plover_flow_steps_pk` PRIMARY KEY(`flow`, `subject`)
);
--> statement-breakpoint
CREATE TABLE `plover_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`topic` text NOT NULL,
	`body` text NOT NULL
);

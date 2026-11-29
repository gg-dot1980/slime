CREATE TABLE IF NOT EXISTS `recording_chunks` (
	`recording` text NOT NULL,
	`seq` integer NOT NULL,
	`created` integer NOT NULL,
	`events` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`recording`, `seq`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `recordings` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`recorder` text NOT NULL,
	`day` text NOT NULL,
	`version` text NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	`client` text DEFAULT '{}' NOT NULL,
	`started` integer NOT NULL,
	`updated` integer NOT NULL,
	`chunks` integer DEFAULT 0 NOT NULL,
	`events` integer DEFAULT 0 NOT NULL,
	`result` text,
	`size` real,
	`eaten` integer,
	`seconds` real,
	`ended` integer
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_recordings_version_started` ON `recordings` (`version`,`started`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_recordings_recorder_day` ON `recordings` (`recorder`,`day`);

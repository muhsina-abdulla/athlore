CREATE TABLE `ask_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`blocks` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ask_messages_created_idx` ON `ask_messages` (`created_at`);
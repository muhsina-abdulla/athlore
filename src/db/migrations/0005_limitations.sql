CREATE TABLE `limitations` (
	`id` text PRIMARY KEY NOT NULL,
	`area` text NOT NULL,
	`muscle_groups` text,
	`avoid` text,
	`note` text,
	`since` text NOT NULL,
	`ended_on` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);

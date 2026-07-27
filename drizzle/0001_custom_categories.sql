CREATE TABLE `category_definitions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_email` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_definitions_owner_name_unique` ON `category_definitions` (`owner_email`,`name`);

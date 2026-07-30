CREATE TABLE `category_exclusions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_email` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_exclusions_owner_name_unique` ON `category_exclusions` (`owner_email`,`name`);

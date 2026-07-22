CREATE TABLE `saved_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_email` text NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`source` text DEFAULT '网页' NOT NULL,
	`domain` text NOT NULL,
	`category` text DEFAULT '生活' NOT NULL,
	`subcategory` text DEFAULT '待整理' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`image_url` text,
	`read_time` integer DEFAULT 5 NOT NULL,
	`read` integer DEFAULT false NOT NULL,
	`ai_processed` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `saved_items_owner_url_unique` ON `saved_items` (`owner_email`,`url`);
--> statement-breakpoint
CREATE INDEX `saved_items_owner_created_idx` ON `saved_items` (`owner_email`,`created_at`);

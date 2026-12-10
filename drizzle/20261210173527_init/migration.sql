CREATE TABLE `notes` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`vendor` text NOT NULL,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`unit` text NOT NULL,
	`price` integer NOT NULL,
	`category` text NOT NULL,
	`total_price` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	CONSTRAINT `fk_notes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY,
	`username` text(100) NOT NULL,
	`email` text(255) NOT NULL UNIQUE,
	`password` text(255) NOT NULL,
	`role` text DEFAULT 'user' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `notes_user_id_idx` ON `notes` (`user_id`);--> statement-breakpoint
CREATE INDEX `notes_date_idx` ON `notes` (`date`);--> statement-breakpoint
CREATE INDEX `notes_category_idx` ON `notes` (`category`);
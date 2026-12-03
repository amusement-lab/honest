CREATE TABLE `__new_notes` (
	`id` text PRIMARY KEY NOT NULL,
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
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Notes created before authentication existed have no owner. Give them to a
-- locked legacy account (the hash below can never be verified) so the migration
-- never has to drop user data.
INSERT OR IGNORE INTO `users` (`id`, `username`, `email`, `password`)
SELECT
	'00000000-0000-4000-8000-000000000000',
	'legacy',
	'legacy@invalid.local',
	'00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000'
WHERE EXISTS (SELECT 1 FROM `notes`);
--> statement-breakpoint
INSERT INTO `__new_notes` (
	`id`, `user_id`, `date`, `vendor`, `name`, `amount`, `unit`, `price`, `category`, `total_price`, `status`
)
SELECT
	`id`,
	'00000000-0000-4000-8000-000000000000',
	`date`,
	`vendor`,
	`name`,
	`amount`,
	`unit`,
	`price`,
	`category`,
	`total_price`,
	`status`
FROM `notes`;
--> statement-breakpoint
DROP TABLE `notes`;
--> statement-breakpoint
ALTER TABLE `__new_notes` RENAME TO `notes`;
--> statement-breakpoint
CREATE INDEX `notes_user_id_idx` ON `notes` (`user_id`);
--> statement-breakpoint
CREATE INDEX `notes_date_idx` ON `notes` (`date`);
--> statement-breakpoint
CREATE INDEX `notes_category_idx` ON `notes` (`category`);

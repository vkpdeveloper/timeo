CREATE TABLE `user_ai_keys` (
	`user_id` text PRIMARY KEY NOT NULL,
	`provider` text DEFAULT 'anthropic' NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`tag` text NOT NULL,
	`last4` text NOT NULL,
	`verified_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`category` integer NOT NULL,
	`expense_date` text NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text,
	`description` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price_cents` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `order_items_order_id_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `order_items_product_id_idx` ON `order_items` (`product_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`customer_id` text NOT NULL,
	`status` integer NOT NULL,
	`total_amount_cents` integer NOT NULL,
	`delivery_date` text,
	`created_at` text NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `orders_customer_id_idx` ON `orders` (`customer_id`);--> statement-breakpoint
CREATE TABLE `product_parts` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`name` text NOT NULL,
	`measurements` text,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `product_parts_product_id_idx` ON `product_parts` (`product_id`);--> statement-breakpoint
CREATE TABLE `production_schedule_parts` (
	`id` text PRIMARY KEY NOT NULL,
	`production_schedule_id` text NOT NULL,
	`name` text NOT NULL,
	`measurements` text,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`production_schedule_id`) REFERENCES `production_schedules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `production_schedule_parts_production_schedule_id_idx` ON `production_schedule_parts` (`production_schedule_id`);--> statement-breakpoint
CREATE TABLE `production_schedules` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`scheduled_date` text NOT NULL,
	`quantity` integer NOT NULL,
	`status` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `production_schedules_product_id_idx` ON `production_schedules` (`product_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`default_sale_price_cents` integer NOT NULL,
	`is_active` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE TABLE `service_order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`service_order_id` text NOT NULL,
	`order_item_id` text,
	`description` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price_cents` integer NOT NULL,
	FOREIGN KEY (`service_order_id`) REFERENCES `service_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `service_order_items_service_order_id_idx` ON `service_order_items` (`service_order_id`);--> statement-breakpoint
CREATE INDEX `service_order_items_order_item_id_idx` ON `service_order_items` (`order_item_id`);--> statement-breakpoint
CREATE TABLE `service_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`scheduled_date` text NOT NULL,
	`status` integer NOT NULL,
	`responsible` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `service_orders_order_id_idx` ON `service_orders` (`order_id`);--> statement-breakpoint
CREATE INDEX `service_orders_customer_id_idx` ON `service_orders` (`customer_id`);
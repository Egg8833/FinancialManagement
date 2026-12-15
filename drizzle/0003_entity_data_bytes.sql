ALTER TABLE "app_state" ADD COLUMN "data_bytes" integer GENERATED ALWAYS AS (octet_length(data::text)) STORED;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "data_bytes" integer GENERATED ALWAYS AS (octet_length(data::text)) STORED;--> statement-breakpoint
ALTER TABLE "liabilities" ADD COLUMN "data_bytes" integer GENERATED ALWAYS AS (octet_length(data::text)) STORED;--> statement-breakpoint
ALTER TABLE "snapshots" ADD COLUMN "data_bytes" integer GENERATED ALWAYS AS (octet_length(data::text)) STORED;
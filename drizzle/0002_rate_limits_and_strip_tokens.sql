CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
-- 本站只用 Google 登入辨識身分,不需要呼叫 Google API;清掉既有的 OAuth token,
-- 降低資料庫外洩時的衝擊(之後新登入的 token 也不會再寫入,見 src/auth.ts)。
UPDATE "accounts" SET "access_token" = NULL, "refresh_token" = NULL, "id_token" = NULL;

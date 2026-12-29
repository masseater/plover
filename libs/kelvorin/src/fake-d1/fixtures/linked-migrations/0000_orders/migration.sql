CREATE TABLE "customers" ("id" integer PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE "order" ("id" integer PRIMARY KEY, "customer_id" integer NOT NULL REFERENCES "customers"("id"));

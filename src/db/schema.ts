import {
  pgTable,
  pgSchema,
  foreignKey,
  unique,
  check,
  uuid,
  text,
  boolean,
  timestamp,
  integer,
  index,
  date,
  uniqueIndex,
  primaryKey,
  pgEnum,
  numeric,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const authSchema = pgSchema("auth");

export const usersInAuth = authSchema.table("users", {
  id: uuid("id").primaryKey().notNull(),
});

export const memberRole = pgEnum("member_role", ["admin", "member"]);
export const notificationChannel = pgEnum("notification_channel", [
  "whatsapp",
  "email",
]);
export const notificationStatus = pgEnum("notification_status", [
  "sent",
  "failed",
]);
export const paymentFrequency = pgEnum("payment_frequency", [
  "one_time",
  "yearly",
  "half_yearly",
  "quarterly",
  "monthly",
]);

export const members = pgTable(
  "members",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    authUserId: uuid("auth_user_id"),
    name: text().notNull(),
    whatsappNumber: text("whatsapp_number"),
    email: text(),
    role: memberRole().default("member").notNull(),
    hasAlertsEnabled: boolean("has_alerts_enabled").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.authUserId],
      foreignColumns: [usersInAuth.id],
      name: "members_auth_user_id_fkey",
    }).onDelete("set null"),
    unique("members_auth_user_id_key").on(table.authUserId),
    unique("members_email_key").on(table.email),
    check(
      "members_whatsapp_number_check",
      sql`whatsapp_number ~ '^\\+[1-9][0-9]{7,14}$'::text`
    ),
  ]
);

export const categories = pgTable(
  "categories",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    name: text().notNull(),
    icon: text(),
    defaultOffsets: integer("default_offsets")
      .array()
      .default([60, 30, 15, 7, 1])
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("categories_name_key").on(table.name),
    check(
      "categories_default_offsets_check",
      sql`cardinality(default_offsets) > 0`
    ),
    check(
      "categories_icon_check",
      sql`(icon IS NULL) OR ((char_length(icon) <= 40) AND (icon ~ '^[a-z0-9-]+$'::text))`
    ),
  ]
);

export const items = pgTable(
  "items",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    ownerMemberId: uuid("owner_member_id").notNull(),
    categoryId: uuid("category_id"),
    title: text().notNull(),
    idLast4: text("id_last4"),
    issueDate: date("issue_date"),
    lastPremiumDueDate: date("last_premium_due_date"),
    expiryDate: date("expiry_date").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }),
    paymentFrequency: paymentFrequency("payment_frequency")
      .default("one_time")
      .notNull(),
    offsetsOverride: integer("offsets_override").array(),
    notes: text(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_items_category_id").using(
      "btree",
      table.categoryId.asc().nullsLast().op("uuid_ops")
    ),
    index("idx_items_expiry_date").using(
      "btree",
      table.expiryDate.asc().nullsLast().op("date_ops")
    ),
    index("idx_items_owner_member_id").using(
      "btree",
      table.ownerMemberId.asc().nullsLast().op("uuid_ops")
    ),
    foreignKey({
      columns: [table.ownerMemberId],
      foreignColumns: [members.id],
      name: "items_owner_member_id_fkey",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.categoryId],
      foreignColumns: [categories.id],
      name: "items_category_id_fkey",
    }).onDelete("set null"),
    check("items_id_last4_check", sql`id_last4 ~ '^[A-Za-z0-9]{1,4}$'::text`),
    check(
      "items_offsets_override_check",
      sql`(offsets_override IS NULL) OR (cardinality(offsets_override) > 0)`
    ),
    check(
      "items_expiry_after_issue_check",
      sql`(issue_date IS NULL) OR (expiry_date >= issue_date)`
    ),
    check(
      "items_last_premium_due_check",
      sql`(last_premium_due_date IS NULL) OR (((issue_date IS NULL) OR (last_premium_due_date >= issue_date)) AND (last_premium_due_date <= expiry_date))`
    ),
    check("items_amount_positive_check", sql`(amount IS NULL) OR (amount > 0)`),
  ]
);

export const itemFiles = pgTable(
  "item_files",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    itemId: uuid("item_id").notNull(),
    storagePath: text("storage_path").notNull(),
    mimeType: text("mime_type"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_item_files_item_id").using(
      "btree",
      table.itemId.asc().nullsLast().op("uuid_ops")
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [items.id],
      name: "item_files_item_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const renewals = pgTable(
  "renewals",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    itemId: uuid("item_id").notNull(),
    oldExpiry: date("old_expiry").notNull(),
    newExpiry: date("new_expiry").notNull(),
    renewedAt: timestamp("renewed_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_renewals_item_id").using(
      "btree",
      table.itemId.asc().nullsLast().op("uuid_ops")
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [items.id],
      name: "renewals_item_id_fkey",
    }).onDelete("cascade"),
    check("renewals_new_expiry_after_old_check", sql`new_expiry > old_expiry`),
  ]
);

export const notificationLogs = pgTable(
  "notification_logs",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    itemId: uuid("item_id").notNull(),
    memberId: uuid("member_id").notNull(),
    expiryDate: date("expiry_date").notNull(),
    daysBefore: integer("days_before").notNull(),
    channel: notificationChannel().notNull(),
    status: notificationStatus().notNull(),
    providerMsgId: text("provider_msg_id"),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("idx_notification_logs_dedupe")
      .using(
        "btree",
        table.itemId.asc().nullsLast().op("uuid_ops"),
        table.memberId.asc().nullsLast().op("uuid_ops"),
        table.expiryDate.asc().nullsLast().op("date_ops"),
        table.daysBefore.asc().nullsLast().op("int4_ops"),
        table.channel.asc().nullsLast().op("enum_ops")
      )
      .where(sql`(status = 'sent'::notification_status)`),
    index("idx_notification_logs_member_id").using(
      "btree",
      table.memberId.asc().nullsLast().op("uuid_ops")
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [items.id],
      name: "notification_logs_item_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.memberId],
      foreignColumns: [members.id],
      name: "notification_logs_member_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const itemWatchers = pgTable(
  "item_watchers",
  {
    itemId: uuid("item_id").notNull(),
    memberId: uuid("member_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_item_watchers_member_id").using(
      "btree",
      table.memberId.asc().nullsLast().op("uuid_ops")
    ),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [items.id],
      name: "item_watchers_item_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.memberId],
      foreignColumns: [members.id],
      name: "item_watchers_member_id_fkey",
    }).onDelete("cascade"),
    primaryKey({
      columns: [table.memberId, table.itemId],
      name: "item_watchers_pkey",
    }),
  ]
);

export type Member = typeof members.$inferSelect;
export type NewMember = typeof members.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Renewal = typeof renewals.$inferSelect;

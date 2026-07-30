import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const savedItems = sqliteTable("saved_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerEmail: text("owner_email").notNull(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  source: text("source").notNull().default("网页"),
  domain: text("domain").notNull(),
  category: text("category").notNull().default("生活"),
  subcategory: text("subcategory").notNull().default("待整理"),
  summary: text("summary").notNull().default(""),
  content: text("content").notNull().default(""),
  imageUrl: text("image_url"),
  readTime: integer("read_time").notNull().default(5),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  aiProcessed: integer("ai_processed", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, table => [
  uniqueIndex("saved_items_owner_url_unique").on(table.ownerEmail, table.url),
  index("saved_items_owner_created_idx").on(table.ownerEmail, table.createdAt),
]);

export const categoryDefinitions = sqliteTable("category_definitions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerEmail: text("owner_email").notNull(),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, table => [
  uniqueIndex("category_definitions_owner_name_unique").on(table.ownerEmail, table.name),
]);

export const categoryExclusions = sqliteTable("category_exclusions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerEmail: text("owner_email").notNull(),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, table => [
  uniqueIndex("category_exclusions_owner_name_unique").on(table.ownerEmail, table.name),
]);

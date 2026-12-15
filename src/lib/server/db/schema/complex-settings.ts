import { jsonb, pgTable, text } from 'drizzle-orm/pg-core';

export const complexSettings = pgTable('complex_settings', {
	key: text().primaryKey(),
	value: jsonb().notNull()
});

export type ComplexSetting = typeof complexSettings.$inferSelect;

import { sql } from 'drizzle-orm';
import { boolean, check, pgTable, smallint } from 'drizzle-orm/pg-core';

export const COMPLEX_SETTINGS_ROW_ID = 1;

export const complexSettings = pgTable(
	'complex_settings',
	{
		id: smallint().primaryKey(),
		invoiceIssuedEmailEnabled: boolean().notNull().default(true)
	},
	(table) => [
		check(
			'complex_settings_single_row_check',
			sql`${table.id} = ${sql.raw(String(COMPLEX_SETTINGS_ROW_ID))}`
		)
	]
);

export type ComplexSettings = typeof complexSettings.$inferSelect;

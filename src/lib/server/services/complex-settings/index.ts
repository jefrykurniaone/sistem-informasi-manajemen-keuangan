import { eq } from 'drizzle-orm';
import { ACTION, requirePermission, type DatabaseWriter } from '../../authz';
import {
	COMPLEX_SETTINGS_ROW_ID,
	complexSettings,
	type ComplexSettings
} from '../../db/schema/complex-settings';

export interface InvoiceIssuedEmailSetting {
	readonly isEnabled: boolean;
}

const MISSING_ROW_MESSAGE =
	'The complex_settings row is missing. It is inserted by drizzle/0014_complex_settings.sql; the migrations have not all run.';

export async function isInvoiceIssuedEmailEnabled(db: DatabaseWriter): Promise<boolean> {
	const settings = await readComplexSettings(db);
	return settings.invoiceIssuedEmailEnabled;
}

export async function readInvoiceIssuedEmailSetting(
	db: DatabaseWriter,
	actorId: string
): Promise<InvoiceIssuedEmailSetting> {
	await requirePermission(db, actorId, ACTION.manageComplexSettings);
	return { isEnabled: await isInvoiceIssuedEmailEnabled(db) };
}

async function readComplexSettings(db: DatabaseWriter): Promise<ComplexSettings> {
	const [settings] = await db
		.select()
		.from(complexSettings)
		.where(eq(complexSettings.id, COMPLEX_SETTINGS_ROW_ID));
	if (!settings) {
		throw new Error(MISSING_ROW_MESSAGE);
	}
	return settings;
}

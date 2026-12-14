import { eq } from 'drizzle-orm';
import { auditEntriesFor, recordAuditEntry } from '../../audit';
import { ACTION, requirePermission, type DatabaseWriter, type Transaction } from '../../authz';
import type { Database } from '../../db';
import { user } from '../../db/schema/auth';
import {
	COMPLEX_SETTINGS_ROW_ID,
	complexSettings,
	type ComplexSettings
} from '../../db/schema/complex-settings';
import type { Clock } from '../../ports/clock';

export interface InvoiceIssuedEmailSetting {
	readonly isEnabled: boolean;
}

export interface SetInvoiceIssuedEmailRequest {
	readonly actorId: string;
	readonly isEnabled: boolean;
}

export interface InvoiceIssuedEmailChange {
	readonly isEnabled: boolean;
	readonly isChanged: boolean;
}

export interface ComplexSettingLastChange {
	readonly actorId: string;
	readonly actorName: string;
	readonly changedAt: Date;
}

export const COMPLEX_SETTING_CHANGED_ACTION = 'complex_setting_changed';

export const INVOICE_ISSUED_EMAIL_SETTING_TARGET = 'invoice_issued_email_enabled';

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

export async function setInvoiceIssuedEmailEnabled(
	db: Database,
	clock: Clock,
	request: SetInvoiceIssuedEmailRequest
): Promise<InvoiceIssuedEmailChange> {
	return db.transaction(async (transaction) => {
		await requirePermission(transaction, request.actorId, ACTION.manageComplexSettings);
		const settings = await lockComplexSettings(transaction);
		if (settings.invoiceIssuedEmailEnabled === request.isEnabled) {
			return { isEnabled: request.isEnabled, isChanged: false };
		}

		await transaction
			.update(complexSettings)
			.set({ invoiceIssuedEmailEnabled: request.isEnabled })
			.where(eq(complexSettings.id, COMPLEX_SETTINGS_ROW_ID));
		await recordAuditEntry(transaction, clock, {
			actorId: request.actorId,
			action: COMPLEX_SETTING_CHANGED_ACTION,
			targetId: INVOICE_ISSUED_EMAIL_SETTING_TARGET,
			before: { value: settings.invoiceIssuedEmailEnabled },
			after: { value: request.isEnabled }
		});
		return { isEnabled: request.isEnabled, isChanged: true };
	});
}

export async function readInvoiceIssuedEmailLastChange(
	db: DatabaseWriter,
	actorId: string
): Promise<ComplexSettingLastChange | undefined> {
	await requirePermission(db, actorId, ACTION.manageComplexSettings);
	const [latest] = await auditEntriesFor(db, INVOICE_ISSUED_EMAIL_SETTING_TARGET);
	if (!latest) {
		return undefined;
	}
	const [actor] = await db
		.select({ name: user.name })
		.from(user)
		.where(eq(user.id, latest.actorId));
	return {
		actorId: latest.actorId,
		actorName: actor?.name ?? latest.actorId,
		changedAt: latest.occurredAt
	};
}

async function readComplexSettings(db: DatabaseWriter): Promise<ComplexSettings> {
	const [settings] = await db
		.select()
		.from(complexSettings)
		.where(eq(complexSettings.id, COMPLEX_SETTINGS_ROW_ID));
	return requireSettingsRow(settings);
}

async function lockComplexSettings(transaction: Transaction): Promise<ComplexSettings> {
	const [settings] = await transaction
		.select()
		.from(complexSettings)
		.where(eq(complexSettings.id, COMPLEX_SETTINGS_ROW_ID))
		.for('update');
	return requireSettingsRow(settings);
}

function requireSettingsRow(settings: ComplexSettings | undefined): ComplexSettings {
	if (!settings) {
		throw new Error(MISSING_ROW_MESSAGE);
	}
	return settings;
}

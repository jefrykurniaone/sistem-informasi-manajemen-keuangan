import { eq } from 'drizzle-orm';
import { auditEntriesFor, recordAuditEntry } from '../../audit';
import { ACTION, requirePermission, type DatabaseWriter, type Transaction } from '../../authz';
import type { Database } from '../../db';
import { user } from '../../db/schema/auth';
import { complexSettings } from '../../db/schema/complex-settings';
import type { Clock } from '../../ports/clock';
import {
	COMPLEX_SETTING_KEYS,
	complexSettingDefinition,
	type ComplexSettingKey,
	type ComplexSettingValue
} from './registry';

export {
	COMPLEX_SETTING_KEYS,
	INVOICE_ISSUED_EMAIL_SETTING_KEY,
	complexSettingDefinition,
	type ComplexSettingKey,
	type ComplexSettingValue
} from './registry';

export interface SetComplexSettingRequest<Key extends ComplexSettingKey> {
	readonly actorId: string;
	readonly key: Key;
	readonly value: ComplexSettingValue<Key>;
}

export interface ComplexSettingChange<Key extends ComplexSettingKey> {
	readonly value: ComplexSettingValue<Key>;
	readonly isChanged: boolean;
}

export interface ComplexSettingLastChange {
	readonly actorId: string;
	readonly actorName: string;
	readonly changedAt: Date;
}

export const COMPLEX_SETTING_CHANGED_ACTION = 'complex_setting_changed';

export async function readComplexSetting<Key extends ComplexSettingKey>(
	db: DatabaseWriter,
	key: Key
): Promise<ComplexSettingValue<Key>> {
	const [row] = await db
		.select({ value: complexSettings.value })
		.from(complexSettings)
		.where(eq(complexSettings.key, key));
	return parseStoredSetting(key, row);
}

export async function getComplexSetting<Key extends ComplexSettingKey>(
	db: DatabaseWriter,
	actorId: string,
	key: Key
): Promise<ComplexSettingValue<Key>> {
	await requirePermission(db, actorId, ACTION.manageComplexSettings);
	return readComplexSetting(db, key);
}

export async function resetComplexSettingsToDefaults(db: DatabaseWriter): Promise<void> {
	for (const key of COMPLEX_SETTING_KEYS) {
		await db
			.update(complexSettings)
			.set({ value: complexSettingDefinition(key).defaultValue })
			.where(eq(complexSettings.key, key));
	}
}

export async function setComplexSetting<Key extends ComplexSettingKey>(
	db: Database,
	clock: Clock,
	request: SetComplexSettingRequest<Key>
): Promise<ComplexSettingChange<Key>> {
	requireAcceptedValue(request.key, request.value);
	return db.transaction(async (transaction) => {
		await requirePermission(transaction, request.actorId, ACTION.manageComplexSettings);
		const stored = await lockComplexSetting(transaction, request.key);
		if (stored === request.value) {
			return { value: request.value, isChanged: false };
		}

		await transaction
			.update(complexSettings)
			.set({ value: request.value })
			.where(eq(complexSettings.key, request.key));
		await recordAuditEntry(transaction, clock, {
			actorId: request.actorId,
			action: COMPLEX_SETTING_CHANGED_ACTION,
			targetId: request.key,
			before: { value: stored },
			after: { value: request.value }
		});
		return { value: request.value, isChanged: true };
	});
}

export async function getComplexSettingLastChange(
	db: DatabaseWriter,
	actorId: string,
	key: ComplexSettingKey
): Promise<ComplexSettingLastChange | undefined> {
	await requirePermission(db, actorId, ACTION.manageComplexSettings);
	const [latest] = await auditEntriesFor(db, key);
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

async function lockComplexSetting<Key extends ComplexSettingKey>(
	transaction: Transaction,
	key: Key
): Promise<ComplexSettingValue<Key>> {
	const [row] = await transaction
		.select({ value: complexSettings.value })
		.from(complexSettings)
		.where(eq(complexSettings.key, key))
		.for('update');
	return parseStoredSetting(key, row);
}

function parseStoredSetting<Key extends ComplexSettingKey>(
	key: Key,
	row: { readonly value: unknown } | undefined
): ComplexSettingValue<Key> {
	const definition = complexSettingDefinition(key);
	if (!row) {
		throw new Error(
			`Complex setting "${key}" has no row in complex_settings. It is inserted by ${definition.migration}; the migrations have not all run.`
		);
	}
	const value = definition.parse(row.value);
	if (value === undefined) {
		throw new Error(
			`Complex setting "${key}" holds ${JSON.stringify(row.value)}, which its registry entry cannot parse.`
		);
	}
	return value;
}

function requireAcceptedValue(key: ComplexSettingKey, value: unknown): void {
	if (complexSettingDefinition(key).parse(value) === undefined) {
		throw new Error(
			`Complex setting "${key}" cannot be set to ${JSON.stringify(value)}, which its registry entry cannot parse.`
		);
	}
}

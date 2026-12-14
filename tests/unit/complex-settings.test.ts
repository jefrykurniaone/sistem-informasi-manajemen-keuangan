import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { PermissionDeniedError } from '#lib/errors.ts';
import { user } from '#lib/server/db/schema/auth.ts';
import { ROLE, userRoles, type Role } from '#lib/server/db/schema/authz.ts';
import { complexSettings } from '#lib/server/db/schema/complex-settings.ts';
import { testDatabase } from '#lib/server/db/test-helpers.ts';
import {
	isInvoiceIssuedEmailEnabled,
	readInvoiceIssuedEmailSetting
} from '#lib/server/services/complex-settings/index.ts';

const testDb = testDatabase();

const CREATED_AT = new Date('2026-03-01T03:00:00.000Z');
const SINGLE_ROW_ID = 1;

beforeEach(async () => {
	await testDb.db
		.insert(complexSettings)
		.values({ id: SINGLE_ROW_ID })
		.onConflictDoUpdate({
			target: complexSettings.id,
			set: { invoiceIssuedEmailEnabled: true }
		});
});

async function insertUser(name: string): Promise<string> {
	const id = randomUUID();
	await testDb.db.insert(user).values({
		id,
		name,
		email: `${id}@komplek.local`,
		emailVerified: true,
		createdAt: CREATED_AT,
		updatedAt: CREATED_AT
	});
	return id;
}

async function insertUserWithRole(name: string, role: Role): Promise<string> {
	const id = await insertUser(name);
	await testDb.db.insert(userRoles).values({ userId: id, role, createdAt: CREATED_AT });
	return id;
}

async function switchInvoiceIssuedEmail(isEnabled: boolean): Promise<void> {
	await testDb.db.update(complexSettings).set({ invoiceIssuedEmailEnabled: isEnabled });
}

describe('the complex_settings table after the migrations', () => {
	it('holds exactly one row, with Email Tagihan switched on', async () => {
		expect(await testDb.db.select().from(complexSettings)).toEqual([
			{ id: SINGLE_ROW_ID, invoiceIssuedEmailEnabled: true }
		]);
	});

	it('refuses a second row under another id', async () => {
		await expect(
			testDb.db.insert(complexSettings).values({ id: SINGLE_ROW_ID + 1 })
		).rejects.toMatchObject({ cause: { constraint: 'complex_settings_single_row_check' } });
	});

	it('refuses a second row under the same id', async () => {
		await expect(
			testDb.db.insert(complexSettings).values({ id: SINGLE_ROW_ID })
		).rejects.toMatchObject({ cause: { constraint: 'complex_settings_pkey' } });
	});
});

describe('isInvoiceIssuedEmailEnabled', () => {
	it('answers true by default', async () => {
		expect(await isInvoiceIssuedEmailEnabled(testDb.db)).toBe(true);
	});

	it('answers false once the row says so', async () => {
		await switchInvoiceIssuedEmail(false);

		expect(await isInvoiceIssuedEmailEnabled(testDb.db)).toBe(false);
	});

	it('refuses to guess when the row is missing', async () => {
		await testDb.db.delete(complexSettings);

		await expect(isInvoiceIssuedEmailEnabled(testDb.db)).rejects.toThrow(
			'The complex_settings row is missing.'
		);
	});
});

describe('readInvoiceIssuedEmailSetting', () => {
	it('lets a superuser read Email Tagihan', async () => {
		const superuserId = await insertUserWithRole('Pengurus Utama', ROLE.superuser);
		await switchInvoiceIssuedEmail(false);

		expect(await readInvoiceIssuedEmailSetting(testDb.db, superuserId)).toEqual({
			isEnabled: false
		});
	});

	it('refuses an admin who is not a superuser', async () => {
		const adminId = await insertUserWithRole('Bendahara', ROLE.admin);

		await expect(readInvoiceIssuedEmailSetting(testDb.db, adminId)).rejects.toThrow(
			PermissionDeniedError
		);
	});

	it('refuses a Warga', async () => {
		const residentId = await insertUser('Warga Biasa');

		await expect(readInvoiceIssuedEmailSetting(testDb.db, residentId)).rejects.toThrow(
			PermissionDeniedError
		);
	});
});

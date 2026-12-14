import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { PermissionDeniedError } from '#lib/errors.ts';
import { auditEntriesFor } from '#lib/server/audit.ts';
import { createConnection, readDatabaseUrl } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema/auth.ts';
import { ROLE, userRoles, type Role } from '#lib/server/db/schema/authz.ts';
import { complexSettings } from '#lib/server/db/schema/complex-settings.ts';
import { testDatabase } from '#lib/server/db/test-helpers.ts';
import { FakeClock } from '#lib/server/ports/fakes.ts';
import {
	COMPLEX_SETTING_CHANGED_ACTION,
	INVOICE_ISSUED_EMAIL_SETTING_TARGET,
	isInvoiceIssuedEmailEnabled,
	readInvoiceIssuedEmailLastChange,
	readInvoiceIssuedEmailSetting,
	setInvoiceIssuedEmailEnabled
} from '#lib/server/services/complex-settings/index.ts';

const testDb = testDatabase();

const CREATED_AT = new Date('2026-03-01T03:00:00.000Z');
const FIRST_CHANGE_AT = new Date('2026-12-14T02:00:00.000Z');
const SECOND_CHANGE_AT = new Date('2026-12-14T05:30:00.000Z');
const SINGLE_ROW_ID = 1;
const WAIT_TIMEOUT_MILLISECONDS = 10_000;
const POLL_MILLISECONDS = 20;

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

async function settingAuditCount(): Promise<number> {
	return (await auditEntriesFor(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_TARGET)).length;
}

async function connectToSchema() {
	const other = createConnection(readDatabaseUrl('TEST_DATABASE_URL'), {
		options: `-c search_path=${testDb.schemaName}`
	});
	const client = await other.pool.connect();
	const [{ pid }] = (await client.query<{ pid: number }>('select pg_backend_pid() as pid')).rows;
	return {
		client,
		pid,
		release: async () => {
			client.release();
			await other.close();
		}
	};
}

async function waitUntilWaitingOn(blockerPid: number): Promise<void> {
	const deadline = Date.now() + WAIT_TIMEOUT_MILLISECONDS;
	while (Date.now() < deadline) {
		const result = await testDb.db.execute<{ waiting: number }>(
			sql`select count(*)::int as waiting from pg_stat_activity activity
				where ${blockerPid}::int = any(pg_blocking_pids(activity.pid))`
		);
		if ((result.rows[0]?.waiting ?? 0) > 0) {
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, POLL_MILLISECONDS));
	}
	throw new Error(`No backend ever waited on backend ${blockerPid}.`);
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

describe('readInvoiceIssuedEmailLastChange', () => {
	it('answers nothing while Email Tagihan has never been changed', async () => {
		const superuserId = await insertUserWithRole('Pengurus Pertama', ROLE.superuser);

		expect(await readInvoiceIssuedEmailLastChange(testDb.db, superuserId)).toBeUndefined();
	});

	it('answers the actor and the instant of the latest change', async () => {
		const firstId = await insertUserWithRole('Pengurus Lama', ROLE.superuser);
		const latestId = await insertUserWithRole('Pengurus Baru', ROLE.superuser);
		await setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
			actorId: firstId,
			isEnabled: false
		});
		await setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(SECOND_CHANGE_AT), {
			actorId: latestId,
			isEnabled: true
		});

		expect(await readInvoiceIssuedEmailLastChange(testDb.db, firstId)).toEqual({
			actorId: latestId,
			actorName: 'Pengurus Baru',
			changedAt: SECOND_CHANGE_AT
		});
	});

	it('refuses an admin who is not a superuser, and a Warga', async () => {
		const adminId = await insertUserWithRole('Bendahara', ROLE.admin);
		const residentId = await insertUser('Warga Biasa');

		for (const actorId of [adminId, residentId]) {
			await expect(readInvoiceIssuedEmailLastChange(testDb.db, actorId)).rejects.toThrow(
				PermissionDeniedError
			);
		}
	});
});

describe('setInvoiceIssuedEmailEnabled', () => {
	it('switches Email Tagihan off, and the next read answers off', async () => {
		const superuserId = await insertUserWithRole('Pengurus Utama', ROLE.superuser);

		expect(
			await setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
				actorId: superuserId,
				isEnabled: false
			})
		).toEqual({ isEnabled: false, isChanged: true });
		expect(await readInvoiceIssuedEmailSetting(testDb.db, superuserId)).toEqual({
			isEnabled: false
		});
	});

	it('records exactly one audit entry with the value before and after', async () => {
		const superuserId = await insertUserWithRole('Pengurus Utama', ROLE.superuser);
		const countBefore = await settingAuditCount();

		await setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(SECOND_CHANGE_AT), {
			actorId: superuserId,
			isEnabled: false
		});

		const entries = await auditEntriesFor(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_TARGET);
		expect(entries).toHaveLength(countBefore + 1);
		expect(entries.filter((entry) => entry.actorId === superuserId)).toMatchObject([
			{
				actorId: superuserId,
				action: COMPLEX_SETTING_CHANGED_ACTION,
				targetId: 'invoice_issued_email_enabled',
				before: { value: true },
				after: { value: false },
				occurredAt: SECOND_CHANGE_AT
			}
		]);
	});

	it('writes nothing when the state sent is the state stored', async () => {
		const superuserId = await insertUserWithRole('Pengurus Utama', ROLE.superuser);
		const countBefore = await settingAuditCount();

		expect(
			await setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
				actorId: superuserId,
				isEnabled: true
			})
		).toEqual({ isEnabled: true, isChanged: false });
		expect(await settingAuditCount()).toBe(countBefore);
		expect(await isInvoiceIssuedEmailEnabled(testDb.db)).toBe(true);
	});

	it('refuses an admin who is not a superuser, and a Warga, and writes nothing', async () => {
		const adminId = await insertUserWithRole('Bendahara', ROLE.admin);
		const residentId = await insertUser('Warga Biasa');
		const countBefore = await settingAuditCount();

		for (const actorId of [adminId, residentId]) {
			await expect(
				setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
					actorId,
					isEnabled: false
				})
			).rejects.toThrow(PermissionDeniedError);
		}
		expect(await isInvoiceIssuedEmailEnabled(testDb.db)).toBe(true);
		expect(await settingAuditCount()).toBe(countBefore);
	});

	it('waits for a concurrent writer holding the row, then reports no change', async () => {
		const superuserId = await insertUserWithRole('Pengurus Bersamaan', ROLE.superuser);
		const countBefore = await settingAuditCount();
		const holder = await connectToSchema();
		try {
			await holder.client.query('begin');
			await holder.client.query('select id from complex_settings where id = $1 for no key update', [
				SINGLE_ROW_ID
			]);

			const change = setInvoiceIssuedEmailEnabled(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
				actorId: superuserId,
				isEnabled: false
			});
			await waitUntilWaitingOn(holder.pid);

			await holder.client.query(
				'update complex_settings set invoice_issued_email_enabled = false where id = $1',
				[SINGLE_ROW_ID]
			);
			await holder.client.query('commit');

			expect(await change).toEqual({ isEnabled: false, isChanged: false });
		} finally {
			await holder.release();
		}
		expect(await settingAuditCount()).toBe(countBefore);
	});
});

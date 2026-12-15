import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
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
	COMPLEX_SETTING_KEYS,
	complexSettingDefinition,
	getComplexSetting,
	getComplexSettingLastChange,
	INVOICE_ISSUED_EMAIL_SETTING_KEY,
	readComplexSetting,
	setComplexSetting
} from '#lib/server/services/complex-settings/index.ts';
import {
	overwriteComplexSetting,
	restoreComplexSettingDefaults
} from '#lib/server/services/complex-settings/test-helpers.ts';

const testDb = testDatabase();

const CREATED_AT = new Date('2026-03-01T03:00:00.000Z');
const FIRST_CHANGE_AT = new Date('2026-12-14T02:00:00.000Z');
const SECOND_CHANGE_AT = new Date('2026-12-14T05:30:00.000Z');
const WAIT_TIMEOUT_MILLISECONDS = 10_000;
const POLL_MILLISECONDS = 20;
const SUPERUSER_NAME = 'Pengurus Utama';
const KEY = INVOICE_ISSUED_EMAIL_SETTING_KEY;

afterEach(async () => {
	await restoreComplexSettingDefaults(testDb.db);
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

async function insertAdminAndResident(): Promise<readonly string[]> {
	return [await insertUserWithRole('Bendahara', ROLE.admin), await insertUser('Warga Biasa')];
}

async function settingAuditCount(): Promise<number> {
	return (await auditEntriesFor(testDb.db, KEY)).length;
}

function switchOff(actorId: string, at: Date = FIRST_CHANGE_AT) {
	return setComplexSetting(testDb.db, new FakeClock(at), { actorId, key: KEY, value: false });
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
	it('holds exactly one row per registry key, each at its registry default', async () => {
		const rows = await testDb.db.select().from(complexSettings).orderBy(complexSettings.key);

		expect(rows).toEqual(
			[...COMPLEX_SETTING_KEYS]
				.sort()
				.map((key) => ({ key, value: complexSettingDefinition(key).defaultValue }))
		);
		expect(rows).toContainEqual({ key: 'invoice_issued_email_enabled', value: true });
	});

	it('refuses a second row under a key that already has one', async () => {
		await expect(
			testDb.db.insert(complexSettings).values({ key: KEY, value: false })
		).rejects.toMatchObject({ cause: { constraint: 'complex_settings_pkey' } });
	});
});

describe('readComplexSetting', () => {
	it('answers the stored value, typed by the registry', async () => {
		expect(await readComplexSetting(testDb.db, KEY)).toBe(true);

		await overwriteComplexSetting(testDb.db, KEY, false);

		expect(await readComplexSetting(testDb.db, KEY)).toBe(false);
	});

	it('fails naming the key and the value when the stored value has the wrong type', async () => {
		await testDb.db.execute(
			sql`update complex_settings set value = '"ya"'::jsonb where key = ${KEY}`
		);

		await expect(readComplexSetting(testDb.db, KEY)).rejects.toThrow(
			'Complex setting "invoice_issued_email_enabled" holds "ya"'
		);
	});

	it('fails naming the key and its migration when the row is missing', async () => {
		await testDb.db.delete(complexSettings).where(eq(complexSettings.key, KEY));

		await expect(readComplexSetting(testDb.db, KEY)).rejects.toThrow(
			'Complex setting "invoice_issued_email_enabled" has no row in complex_settings. It is inserted by drizzle/0014_complex_settings.sql'
		);
	});
});

describe('getComplexSetting', () => {
	it('lets a superuser read a setting', async () => {
		const superuserId = await insertUserWithRole(SUPERUSER_NAME, ROLE.superuser);
		await overwriteComplexSetting(testDb.db, KEY, false);

		expect(await getComplexSetting(testDb.db, superuserId, KEY)).toBe(false);
	});

	it('refuses an admin who is not a superuser, and a Warga', async () => {
		for (const actorId of await insertAdminAndResident()) {
			await expect(getComplexSetting(testDb.db, actorId, KEY)).rejects.toThrow(
				PermissionDeniedError
			);
		}
	});
});

describe('getComplexSettingLastChange', () => {
	it('answers nothing while the setting has never been changed', async () => {
		const superuserId = await insertUserWithRole('Pengurus Pertama', ROLE.superuser);

		expect(await getComplexSettingLastChange(testDb.db, superuserId, KEY)).toBeUndefined();
	});

	it('answers the actor and the instant of the latest change', async () => {
		const firstId = await insertUserWithRole('Pengurus Lama', ROLE.superuser);
		const latestId = await insertUserWithRole('Pengurus Baru', ROLE.superuser);
		await switchOff(firstId);
		await setComplexSetting(testDb.db, new FakeClock(SECOND_CHANGE_AT), {
			actorId: latestId,
			key: KEY,
			value: true
		});

		expect(await getComplexSettingLastChange(testDb.db, firstId, KEY)).toEqual({
			actorId: latestId,
			actorName: 'Pengurus Baru',
			changedAt: SECOND_CHANGE_AT
		});
	});

	it('refuses an admin who is not a superuser, and a Warga', async () => {
		for (const actorId of await insertAdminAndResident()) {
			await expect(getComplexSettingLastChange(testDb.db, actorId, KEY)).rejects.toThrow(
				PermissionDeniedError
			);
		}
	});
});

describe('setComplexSetting', () => {
	it('changes the value, and the next read answers the new one', async () => {
		const superuserId = await insertUserWithRole(SUPERUSER_NAME, ROLE.superuser);

		expect(await switchOff(superuserId)).toEqual({ value: false, isChanged: true });
		expect(await getComplexSetting(testDb.db, superuserId, KEY)).toBe(false);
	});

	it('records exactly one audit entry with the value before and after', async () => {
		const superuserId = await insertUserWithRole(SUPERUSER_NAME, ROLE.superuser);
		const countBefore = await settingAuditCount();

		await switchOff(superuserId, SECOND_CHANGE_AT);

		const entries = await auditEntriesFor(testDb.db, KEY);
		expect(entries).toHaveLength(countBefore + 1);
		expect(entries.filter((entry) => entry.actorId === superuserId)).toMatchObject([
			{
				action: COMPLEX_SETTING_CHANGED_ACTION,
				targetId: 'invoice_issued_email_enabled',
				before: { value: true },
				after: { value: false },
				occurredAt: SECOND_CHANGE_AT
			}
		]);
	});

	it('writes nothing when the value sent is the value stored', async () => {
		const superuserId = await insertUserWithRole(SUPERUSER_NAME, ROLE.superuser);
		const countBefore = await settingAuditCount();

		expect(
			await setComplexSetting(testDb.db, new FakeClock(FIRST_CHANGE_AT), {
				actorId: superuserId,
				key: KEY,
				value: true
			})
		).toEqual({ value: true, isChanged: false });
		expect(await settingAuditCount()).toBe(countBefore);
		expect(await readComplexSetting(testDb.db, KEY)).toBe(true);
	});

	it('refuses a value of another type than its registry entry, and writes nothing', async () => {
		const superuserId = await insertUserWithRole(SUPERUSER_NAME, ROLE.superuser);
		const countBefore = await settingAuditCount();
		const request = {
			actorId: superuserId,
			key: KEY,
			value: 'ya'
		} as const;

		await expect(
			// @ts-expect-error the registry types Email Tagihan as a boolean, so a string fails check
			setComplexSetting(testDb.db, new FakeClock(FIRST_CHANGE_AT), request)
		).rejects.toThrow('Complex setting "invoice_issued_email_enabled" cannot be set to "ya"');
		expect(await readComplexSetting(testDb.db, KEY)).toBe(true);
		expect(await settingAuditCount()).toBe(countBefore);
	});

	it('refuses an admin who is not a superuser, and a Warga, and writes nothing', async () => {
		const countBefore = await settingAuditCount();

		for (const actorId of await insertAdminAndResident()) {
			await expect(switchOff(actorId)).rejects.toThrow(PermissionDeniedError);
		}
		expect(await readComplexSetting(testDb.db, KEY)).toBe(true);
		expect(await settingAuditCount()).toBe(countBefore);
	});

	it('waits for a concurrent writer holding the row, then follows the state it committed', async () => {
		const superuserId = await insertUserWithRole('Pengurus Bersamaan', ROLE.superuser);
		const countBefore = await settingAuditCount();
		const holder = await connectToSchema();
		try {
			await holder.client.query('begin');
			await holder.client.query(
				'select key from complex_settings where key = $1 for no key update',
				[KEY]
			);

			const change = switchOff(superuserId);
			await waitUntilWaitingOn(holder.pid);

			await holder.client.query(
				`update complex_settings set value = 'false'::jsonb where key = $1`,
				[KEY]
			);
			await holder.client.query('commit');

			expect(await change).toEqual({ value: false, isChanged: false });
		} finally {
			await holder.release();
		}
		expect(await settingAuditCount()).toBe(countBefore);
	});
});

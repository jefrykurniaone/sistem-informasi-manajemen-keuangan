import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rupiah } from '#lib/money.ts';
import { user } from '#lib/server/db/schema/auth.ts';
import { ROLE, userRoles } from '#lib/server/db/schema/authz.ts';
import { duesRates } from '#lib/server/db/schema/dues-rate.ts';
import { emailQueue } from '#lib/server/db/schema/email.ts';
import { invoices } from '#lib/server/db/schema/invoice.ts';
import { OCCUPANCY_ROLE, occupancies } from '#lib/server/db/schema/occupancy.ts';
import { residents } from '#lib/server/db/schema/resident.ts';
import { jobRuns } from '#lib/server/db/schema/scheduler.ts';
import { units } from '#lib/server/db/schema/unit.ts';
import { testDatabase } from '#lib/server/db/test-helpers.ts';
import { INVOICE_ISSUED_KIND } from '#lib/server/email/templates/invoice-issued.ts';
import { FakeClock } from '#lib/server/ports/fakes.ts';
import { JOB_OUTCOME, JobRegistry, runJob, triggerJob } from '#lib/server/scheduler/index.ts';
import { INVOICE_ISSUED_EMAIL_SETTING_KEY } from '#lib/server/services/complex-settings/index.ts';
import {
	overwriteComplexSetting,
	restoreComplexSettingDefaults
} from '#lib/server/services/complex-settings/test-helpers.ts';
import { describeSwitchedOffEmails } from '#lib/server/services/dues/invoice-email-switch.ts';
import {
	issueInvoicesForPeriod,
	NOTIFICATION_SKIP_REASON,
	type InvoiceIssuanceSummary,
	type NotificationSkipReason
} from '#lib/server/services/dues/issuance.ts';
import { INVOICE_ISSUANCE_JOB_NAME, invoiceIssuanceJob } from '#lib/server/services/dues/jobs.ts';

const testDb = testDatabase();

const PERIOD = '2026-03';
const DURING_PERIOD = '2026-03-01T03:00:00.000Z';
const MONTHLY_RATE = rupiah(150_000);
const UNIT_NUMBER = '1';
const SWITCHED_OFF_LOG = 'switched off in Pengaturan Komplek';

afterEach(() => {
	vi.restoreAllMocks();
});

beforeEach(async () => {
	await restoreComplexSettingDefaults(testDb.db);
	await testDb.db.delete(invoices);
	await testDb.db.delete(occupancies);
	await testDb.db.delete(units);
	await testDb.db.delete(duesRates);
	await testDb.db.delete(jobRuns);
	await testDb.db.delete(emailQueue);
});

let sequence = 0;

async function insertUnitWithPrimaryOccupant(): Promise<{ id: string; block: string }> {
	sequence += 1;
	const now = new Date(DURING_PERIOD);
	const [unit] = await testDb.db
		.insert(units)
		.values({ block: `SWITCH-${sequence}`, number: UNIT_NUMBER, isActive: true, createdAt: now })
		.returning();
	const userId = randomUUID();
	await testDb.db.insert(user).values({
		id: userId,
		name: `Penanggung Jawab ${sequence}`,
		email: `${userId}@komplek.local`,
		emailVerified: true,
		createdAt: now,
		updatedAt: now
	});
	const [resident] = await testDb.db
		.insert(residents)
		.values({ userId, createdAt: now })
		.returning();
	await testDb.db.insert(occupancies).values({
		unitId: unit.id,
		residentId: resident.id,
		role: OCCUPANCY_ROLE.owner,
		startedOn: '2026-01-01',
		endedOn: null,
		isPrimaryOccupant: true,
		createdAt: now
	});
	return { id: unit.id, block: unit.block };
}

async function insertRate(): Promise<void> {
	await testDb.db.insert(duesRates).values({
		amount: MONTHLY_RATE,
		effectiveFrom: '2026-01-01',
		createdAt: new Date(DURING_PERIOD)
	});
}

async function invoiceIssuedEmailCount(): Promise<number> {
	const rows = await testDb.db
		.select()
		.from(emailQueue)
		.where(eq(emailQueue.kind, INVOICE_ISSUED_KIND));
	return rows.length;
}

function summaryWith(reasons: readonly NotificationSkipReason[]): InvoiceIssuanceSummary {
	return {
		period: PERIOD,
		issuanceDay: '2026-03-01',
		dueDate: '2026-03-05',
		amount: MONTHLY_RATE,
		unitCount: reasons.length,
		issuedCount: reasons.length,
		skipped: [],
		skippedNotifications: reasons.map((reason, index) => ({
			unitId: `unit-${index}`,
			block: 'A',
			number: String(index),
			reason
		}))
	};
}

describe('describeSwitchedOffEmails', () => {
	it('says nothing when no email was switched off', () => {
		const summary = summaryWith([NOTIFICATION_SKIP_REASON.noActivePrimaryOccupant]);

		expect(describeSwitchedOffEmails(summary)).toBeUndefined();
	});

	it('counts only the emails the switch held back', () => {
		const summary = summaryWith([
			NOTIFICATION_SKIP_REASON.emailSwitchedOff,
			NOTIFICATION_SKIP_REASON.emailSwitchedOff,
			NOTIFICATION_SKIP_REASON.noActivePrimaryOccupant
		]);

		expect(describeSwitchedOffEmails(summary)).toBe(
			'Period 2026-03: the "invoice-issued" email is switched off in Pengaturan Komplek; 2 emails not queued.'
		);
	});
});

describe('issuing with the invoice-issued email switched off', () => {
	it('issues every Tagihan as usual and queues no email', async () => {
		await insertRate();
		const unit = await insertUnitWithPrimaryOccupant();

		const summary = await issueInvoicesForPeriod(testDb.db, new FakeClock(DURING_PERIOD), PERIOD, {
			isInvoiceEmailEnabled: false
		});

		expect(summary).toMatchObject({ issuedCount: 1, amount: MONTHLY_RATE, skipped: [] });
		expect(await testDb.db.select().from(invoices)).toHaveLength(1);
		expect(summary.skippedNotifications).toEqual([
			{
				unitId: unit.id,
				block: unit.block,
				number: UNIT_NUMBER,
				reason: NOTIFICATION_SKIP_REASON.emailSwitchedOff
			}
		]);
		expect(await invoiceIssuedEmailCount()).toBe(0);
	});

	it('queues the email when no option is given, as before the switch existed', async () => {
		await insertRate();
		await insertUnitWithPrimaryOccupant();

		const summary = await issueInvoicesForPeriod(testDb.db, new FakeClock(DURING_PERIOD), PERIOD);

		expect(summary.skippedNotifications).toEqual([]);
		expect(await invoiceIssuedEmailCount()).toBe(1);
	});
});

describe('the issue-invoices job reading Email Tagihan from Pengaturan Komplek', () => {
	it('issues every Tagihan, queues no email and warns about Pengaturan Komplek when it is off', async () => {
		await overwriteComplexSetting(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_KEY, false);
		await insertRate();
		const units = [await insertUnitWithPrimaryOccupant(), await insertUnitWithPrimaryOccupant()];
		const logs = captureConsole();

		const outcome = await runJob({
			db: testDb.db,
			clock: new FakeClock(DURING_PERIOD),
			job: invoiceIssuanceJob()
		});

		expect(outcome.outcome).toBe(JOB_OUTCOME.succeeded);
		expect(await testDb.db.select().from(invoices)).toHaveLength(units.length);
		expect(await invoiceIssuedEmailCount()).toBe(0);
		expect(logs.info).toEqual([expect.stringContaining(`${units.length} invoices issued`)]);
		expect(logs.warn).toEqual([
			`Period ${PERIOD}: the "${INVOICE_ISSUED_KIND}" email is ${SWITCHED_OFF_LOG}; ${units.length} emails not queued.`
		]);
		expect(logs.warn[0]).not.toContain('INVOICE_ISSUED');
	});

	it('records every invoiced Unit as email-switched-off in the run summary', async () => {
		await overwriteComplexSetting(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_KEY, false);
		await insertRate();
		const unit = await insertUnitWithPrimaryOccupant();
		const reported: InvoiceIssuanceSummary[] = [];

		await runJob({
			db: testDb.db,
			clock: new FakeClock(DURING_PERIOD),
			job: invoiceIssuanceJob({ report: (summary) => reported.push(summary) })
		});

		expect(reported).toHaveLength(1);
		expect(reported[0]).toMatchObject({ period: PERIOD, issuedCount: 1, skipped: [] });
		expect(reported[0].skippedNotifications).toEqual([
			{
				unitId: unit.id,
				block: unit.block,
				number: UNIT_NUMBER,
				reason: NOTIFICATION_SKIP_REASON.emailSwitchedOff
			}
		]);
	});

	it('queues one email per invoiced Unit and warns about nothing when it is on', async () => {
		await insertRate();
		await insertUnitWithPrimaryOccupant();
		await insertUnitWithPrimaryOccupant();
		const logs = captureConsole();

		const outcome = await runJob({
			db: testDb.db,
			clock: new FakeClock(DURING_PERIOD),
			job: invoiceIssuanceJob()
		});

		expect(outcome.outcome).toBe(JOB_OUTCOME.succeeded);
		expect(await testDb.db.select().from(invoices)).toHaveLength(2);
		expect(await invoiceIssuedEmailCount()).toBe(2);
		expect(logs.warn).toEqual([]);
	});

	it('reads the value again on every run, including a run started by hand', async () => {
		await insertRate();
		await insertUnitWithPrimaryOccupant();
		const job = invoiceIssuanceJob({ report: () => undefined });
		const registry = new JobRegistry();
		registry.register(job);
		await overwriteComplexSetting(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_KEY, false);

		const manual = await triggerJob({
			db: testDb.db,
			clock: new FakeClock(DURING_PERIOD),
			registry,
			actorId: await insertSuperuser(),
			jobName: INVOICE_ISSUANCE_JOB_NAME
		});

		expect(manual?.outcome).toBe(JOB_OUTCOME.succeeded);
		expect(await invoiceIssuedEmailCount()).toBe(0);

		await overwriteComplexSetting(testDb.db, INVOICE_ISSUED_EMAIL_SETTING_KEY, true);
		await insertUnitWithPrimaryOccupant();
		await testDb.db.delete(jobRuns);
		const scheduled = await runJob({ db: testDb.db, clock: new FakeClock(DURING_PERIOD), job });

		expect(scheduled.outcome).toBe(JOB_OUTCOME.succeeded);
		expect(await testDb.db.select().from(invoices)).toHaveLength(2);
		expect(await invoiceIssuedEmailCount()).toBe(1);
	});
});

async function insertSuperuser(): Promise<string> {
	const userId = randomUUID();
	const now = new Date(DURING_PERIOD);
	await testDb.db.insert(user).values({
		id: userId,
		name: 'Pengurus Pekerjaan',
		email: `${userId}@komplek.local`,
		emailVerified: true,
		createdAt: now,
		updatedAt: now
	});
	await testDb.db.insert(userRoles).values({ userId, role: ROLE.superuser, createdAt: now });
	return userId;
}

function captureConsole(): { info: string[]; warn: string[] } {
	const logs = { info: [] as string[], warn: [] as string[] };
	vi.spyOn(console, 'info').mockImplementation((message: string) => {
		logs.info.push(message);
	});
	vi.spyOn(console, 'warn').mockImplementation((message: string) => {
		logs.warn.push(message);
	});
	return logs;
}

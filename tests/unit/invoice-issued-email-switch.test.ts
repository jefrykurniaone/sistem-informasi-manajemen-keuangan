import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { rupiah } from '#lib/money.ts';
import { user } from '#lib/server/db/schema/auth.ts';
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
import { JOB_OUTCOME, runJob } from '#lib/server/scheduler/index.ts';
import {
	describeSwitchedOffEmails,
	INVOICE_ISSUED_EMAIL_SWITCH,
	isInvoiceIssuedEmailEnabled
} from '#lib/server/services/dues/invoice-email-switch.ts';
import {
	issueInvoicesForPeriod,
	NOTIFICATION_SKIP_REASON,
	type InvoiceIssuanceSummary,
	type NotificationSkipReason
} from '#lib/server/services/dues/issuance.ts';
import { invoiceIssuanceJob } from '#lib/server/services/dues/jobs.ts';

const testDb = testDatabase();

const PERIOD = '2026-03';
const DURING_PERIOD = '2026-03-01T03:00:00.000Z';
const MONTHLY_RATE = rupiah(150_000);
const UNIT_NUMBER = '1';

beforeEach(async () => {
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

describe('isInvoiceIssuedEmailEnabled', () => {
	it.each([
		['unset', undefined, true],
		['empty', '', true],
		['true', 'true', true],
		['false', 'false', false],
		['false in capitals with spaces around it', '  FALSE ', false]
	])('reads %s as %s without a warning', (_label, value, expected) => {
		const warnings: string[] = [];

		const isEnabled = isInvoiceIssuedEmailEnabled(
			{ [INVOICE_ISSUED_EMAIL_SWITCH]: value },
			(message) => warnings.push(message)
		);

		expect(isEnabled).toBe(expected);
		expect(warnings).toEqual([]);
	});

	it('keeps the email on for a value it does not recognise, and warns about it', () => {
		const warnings: string[] = [];

		const isEnabled = isInvoiceIssuedEmailEnabled(
			{ [INVOICE_ISSUED_EMAIL_SWITCH]: 'no' },
			(message) => warnings.push(message)
		);

		expect(isEnabled).toBe(true);
		expect(warnings).toHaveLength(1);
		expect(warnings[0]).toContain(INVOICE_ISSUED_EMAIL_SWITCH);
	});
});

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
			'Period 2026-03: the "invoice-issued" email is switched off by INVOICE_ISSUED_EMAIL_ENABLED=false; 2 emails not queued.'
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

	it('reads the switch when the scheduler runs the job', async () => {
		await insertRate();
		await insertUnitWithPrimaryOccupant();
		const reported: InvoiceIssuanceSummary[] = [];

		const outcome = await runJob({
			db: testDb.db,
			clock: new FakeClock(DURING_PERIOD),
			job: invoiceIssuanceJob({
				report: (summary) => reported.push(summary),
				isInvoiceEmailEnabled: () => false
			})
		});

		expect(outcome.outcome).toBe(JOB_OUTCOME.succeeded);
		expect(reported[0]).toMatchObject({ period: PERIOD, issuedCount: 1 });
		expect(describeSwitchedOffEmails(reported[0])).toContain('1 emails not queued');
		expect(await invoiceIssuedEmailCount()).toBe(0);
	});
});

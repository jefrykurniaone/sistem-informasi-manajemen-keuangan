import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const STATUS_ON = 'Email Tagihan: Menyala';
const STATUS_OFF = 'Email Tagihan: Mati';
const SWITCH_OFF = 'Matikan';
const SWITCH_ON = 'Nyalakan';
const SWITCH_OFF_EXPLAIN =
	'Tagihan tetap terbit setiap tanggal 1, tetapi Penanggung Jawab tidak menerima email. Bulan yang terlewat tidak dikirim ulang.';
const SWITCH_ON_EXPLAIN =
	'Email dikirim lagi mulai penerbitan Tagihan berikutnya. Bulan yang sudah terbit tidak dikirim.';
const LAST_CHANGED = /Terakhir diubah oleh .+ pada .+ WIB/;

async function openJobs(page: Page): Promise<void> {
	await page.goto('/admin/jobs');
	await page.waitForLoadState('networkidle');
}

function issuanceSection(page: Page): Locator {
	return page.getByRole('region', { name: 'Penerbitan Tagihan', exact: true });
}

interface SwitchStep {
	readonly label: string;
	readonly explanation: string;
	readonly message: string;
}

async function confirmSwitch(page: Page, step: SwitchStep): Promise<void> {
	const dialog = page.locator('dialog[open]');
	await issuanceSection(page).getByRole('button', { name: step.label, exact: true }).click();
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText(step.explanation);
	await dialog.getByRole('button', { name: step.label, exact: true }).click();
	await expect(page.getByRole('status')).toHaveText(step.message);
	await page.waitForLoadState('networkidle');
}

test('a superuser switches Email Tagihan off and back on through the confirmation dialog', async ({
	superuserPage: page
}) => {
	await openJobs(page);
	const section = issuanceSection(page);
	const status = page.getByRole('status');

	await test.step('Batal leaves Email Tagihan on and shows no status message', async () => {
		const dialog = page.locator('dialog[open]');
		await section.getByRole('button', { name: SWITCH_OFF, exact: true }).click();
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(SWITCH_OFF_EXPLAIN);
		await dialog.getByRole('button', { name: 'Batal', exact: true }).click();
		await expect(dialog).toBeHidden();
		await expect(section).toContainText(STATUS_ON);
		await expect(status).toHaveCount(0);
	});

	await test.step('Matikan and confirm switches Email Tagihan off', async () => {
		await confirmSwitch(page, {
			label: SWITCH_OFF,
			explanation: SWITCH_OFF_EXPLAIN,
			message: 'Email Tagihan dimatikan.'
		});
		await expect(section).toContainText(STATUS_OFF);
		await expect(section).toContainText(LAST_CHANGED);
	});

	await test.step('Nyalakan and confirm switches Email Tagihan back on', async () => {
		await confirmSwitch(page, {
			label: SWITCH_ON,
			explanation: SWITCH_ON_EXPLAIN,
			message: 'Email Tagihan dinyalakan.'
		});
		await expect(section).toContainText(STATUS_ON);
		await expect(section).toContainText(LAST_CHANGED);
	});
});

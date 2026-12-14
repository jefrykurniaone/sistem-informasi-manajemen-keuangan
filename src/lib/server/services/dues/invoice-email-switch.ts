import { INVOICE_ISSUED_KIND } from '../../email/templates/invoice-issued';
import { NOTIFICATION_SKIP_REASON, type InvoiceIssuanceSummary } from './issuance';

export function describeSwitchedOffEmails(summary: InvoiceIssuanceSummary): string | undefined {
	const switchedOff = summary.skippedNotifications.filter(
		(skip) => skip.reason === NOTIFICATION_SKIP_REASON.emailSwitchedOff
	).length;
	if (switchedOff === 0) {
		return undefined;
	}
	return `Period ${summary.period}: the "${INVOICE_ISSUED_KIND}" email is switched off in Pengaturan Komplek; ${switchedOff} emails not queued.`;
}

import { INVOICE_ISSUED_KIND } from '../../email/templates/invoice-issued';
import { NOTIFICATION_SKIP_REASON, type InvoiceIssuanceSummary } from './issuance';

export const INVOICE_ISSUED_EMAIL_SWITCH = 'INVOICE_ISSUED_EMAIL_ENABLED';

const SWITCHED_ON_VALUE = 'true';
const SWITCHED_OFF_VALUE = 'false';

export function isInvoiceIssuedEmailEnabled(
	environment: NodeJS.ProcessEnv = process.env,
	warn: (message: string) => void = console.warn
): boolean {
	const value = environment[INVOICE_ISSUED_EMAIL_SWITCH]?.trim().toLowerCase() ?? '';
	if (value === SWITCHED_OFF_VALUE) {
		return false;
	}
	if (value !== '' && value !== SWITCHED_ON_VALUE) {
		warn(
			`${INVOICE_ISSUED_EMAIL_SWITCH} is neither "${SWITCHED_ON_VALUE}" nor "${SWITCHED_OFF_VALUE}"; the "${INVOICE_ISSUED_KIND}" email stays switched on.`
		);
	}
	return true;
}

export function describeSwitchedOffEmails(summary: InvoiceIssuanceSummary): string | undefined {
	const switchedOff = summary.skippedNotifications.filter(
		(skip) => skip.reason === NOTIFICATION_SKIP_REASON.emailSwitchedOff
	).length;
	if (switchedOff === 0) {
		return undefined;
	}
	return `Period ${summary.period}: the "${INVOICE_ISSUED_KIND}" email is switched off by ${INVOICE_ISSUED_EMAIL_SWITCH}=${SWITCHED_OFF_VALUE}; ${switchedOff} emails not queued.`;
}

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import {
		INVOICE_ISSUED_EMAIL_FIELD,
		INVOICE_ISSUED_EMAIL_VALUE_DISABLED,
		INVOICE_ISSUED_EMAIL_VALUE_ENABLED
	} from '#lib/invoice-issued-email-form.ts';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		readonly action: string;
		readonly isOpen: boolean;
		readonly shouldEnable: boolean;
		readonly onClose: () => void;
	}

	let { action, isOpen, shouldEnable, onClose }: Readonly<Props> = $props();

	const uid = $props.id();

	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) {
			return;
		}
		if (isOpen && !dialog.open) {
			dialog.showModal();
		} else if (!isOpen && dialog.open) {
			dialog.close();
		}
	});
</script>

<dialog
	bind:this={dialog}
	onclose={onClose}
	aria-labelledby="invoice-email-heading-{uid}"
	aria-describedby="invoice-email-explain-{uid}"
	class="w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-border bg-background p-0 text-foreground backdrop:bg-black/50"
>
	{#if isOpen}
		<form method="POST" {action} class="flex flex-col gap-4 p-4">
			<input
				type="hidden"
				name={INVOICE_ISSUED_EMAIL_FIELD}
				value={shouldEnable
					? INVOICE_ISSUED_EMAIL_VALUE_ENABLED
					: INVOICE_ISSUED_EMAIL_VALUE_DISABLED}
			/>

			<h2 id="invoice-email-heading-{uid}" class="text-lg font-semibold">
				{shouldEnable
					? m.adminJobs_invoiceIssuedEmail_onHeading()
					: m.adminJobs_invoiceIssuedEmail_offHeading()}
			</h2>

			<p id="invoice-email-explain-{uid}" class="text-sm text-muted-foreground">
				{shouldEnable
					? m.adminJobs_invoiceIssuedEmail_onExplain()
					: m.adminJobs_invoiceIssuedEmail_offExplain()}
			</p>

			<div class="flex flex-wrap gap-2">
				<Button type="submit" class="h-11 min-w-24">
					{shouldEnable
						? m.adminJobs_invoiceIssuedEmail_switchOn()
						: m.adminJobs_invoiceIssuedEmail_switchOff()}
				</Button>
				<Button type="button" variant="outline" class="h-11 min-w-24" onclick={onClose}>
					{m.adminJobs_invoiceIssuedEmail_cancel()}
				</Button>
			</div>
		</form>
	{/if}
</dialog>

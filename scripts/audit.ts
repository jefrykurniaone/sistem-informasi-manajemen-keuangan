import { spawnSync } from 'node:child_process';

/**
 * Runs `bun audit` over the whole lockfile and fails for every advisory that is not in
 * `IGNORED_ADVISORIES`. `bun run audit` runs it locally, and the Security workflow
 * (`.github/workflows/security.yml`) runs the same command on every pull request and push to `main`.
 *
 * ## Why it is not part of the gate
 *
 * An advisory published in the middle of a run must not fail a wave of unrelated tickets, so the
 * four gate commands stay as they are and this check has a workflow of its own.
 *
 * ## Why it checks every dependency
 *
 * No `--prod` flag: SvelteKit, Svelte and Vite sit in `devDependencies` but are bundled into the
 * build, so a flaw in them reaches production all the same.
 *
 * ## The threshold
 *
 * `--audit-level=low` is Bun's default, written out so the threshold can be read here. Anything at
 * or above it fails the check.
 *
 * ## The ignore list
 *
 * An entry is a decision that an advisory does not apply to this repository, so it carries the
 * reason and the condition that retires it. Entries are keyed by GHSA id: a CVE id does not match
 * the registry data `bun audit` reads.
 *
 * - To add one, prove that the advisory is not reachable here, then add an entry with all five
 *   fields. A missing field is a defect in the entry, not a formality.
 * - To remove one, delete the entry once its `removeWhen` condition holds, and run
 *   `bun run audit`: it must still exit 0.
 *
 * The output of `bun audit` is passed through as it is, and this script exits with its exit code.
 */

const AUDIT_LEVEL = 'low';

interface IgnoredAdvisory {
	/** The GHSA id, as `bun audit` prints it. */
	readonly id: string;
	/** The vulnerable package and version, and the parent that brings it in. */
	readonly package: string;
	readonly parent: string;
	/** Why the advisory does not apply to this repository. */
	readonly reason: string;
	/** The condition that retires the entry. */
	readonly removeWhen: string;
}

const IGNORED_ADVISORIES: readonly IgnoredAdvisory[] = [
	{
		id: 'GHSA-67mh-4wv8-2f99',
		package: 'esbuild 0.18.20',
		parent: 'drizzle-kit > @esbuild-kit/core-utils > esbuild',
		reason:
			"The flaw is in esbuild's serve mode, which drizzle-kit never starts: it only transforms its own config and schema files.",
		removeWhen: 'drizzle-kit no longer brings in an esbuild below 0.25.0.'
	},
	{
		id: 'GHSA-rj75-hqrm-r3gf',
		package: 'postcss-selector-parser 6.0.10',
		parent: '@tailwindcss/typography 0.5.20',
		reason:
			"The package runs only at build time and reads this repository's own CSS, never input from a visitor.",
		removeWhen: '@tailwindcss/typography brings in postcss-selector-parser 7.1.6 or newer.'
	},
	{
		id: 'GHSA-gcqx-w48m-w2h4',
		package: 'deepmerge 4.3.1',
		parent: '@sveltejs/vite-plugin-svelte > deepmerge',
		reason:
			"The parent is a build tool that merges this repository's own configuration. The deepmerge package code is not in the production build output.",
		removeWhen: 'A fixed deepmerge is published and @sveltejs/vite-plugin-svelte depends on it.'
	},
	{
		id: 'GHSA-2756-j7rr-9464',
		package: 'unzipper 0.10.14',
		parent: 'exceljs > unzipper',
		reason:
			"The path traversal is in unzipper's Extract, which writes archive entries to disk. ExcelJS only calls unzipper.Parse, in its streaming WorkbookReader, and reads entries in memory; this repository reads uploads through workbook.xlsx.load, which parses with JSZip and never reaches unzipper.",
		removeWhen: 'exceljs depends on unzipper 0.12.5 or newer, or exceljs leaves the dependencies.'
	},
	{
		id: 'GHSA-c6wh-w8c3-cv3g',
		package: 'glob 7.2.3',
		parent: 'exceljs > archiver > archiver-utils > glob',
		reason:
			'The flaw drops an absolute ignore pattern when glob runs with an ignore option and a root or cwd containing braces. archiver-utils calls glob only from file.expand, which neither archiver nor ExcelJS calls: ExcelJS appends in-memory buffers to its archive and never globs the filesystem.',
		removeWhen:
			'exceljs brings in archiver-utils with glob 14.0.6 or newer, or exceljs leaves the dependencies.'
	}
];

const args = [
	'audit',
	`--audit-level=${AUDIT_LEVEL}`,
	...IGNORED_ADVISORIES.map((advisory) => `--ignore=${advisory.id}`)
];

// `bun audit` only reports a count of ignored advisories, so the log would not say which ones. These
// lines make a reader of the CI log see exactly what was ignored.
for (const advisory of IGNORED_ADVISORIES) {
	console.log(`audit: ignoring ${advisory.id} (${advisory.package}, via ${advisory.parent})`);
}

// `process.execPath` is the Bun that runs this script, so the audit uses the same version.
const result = spawnSync(process.execPath, args, { stdio: 'inherit' });

if (result.error) {
	console.error(`audit: could not run bun audit (${result.error.message}).`);
	process.exit(1);
}

// A process ended by a signal has no status; that is a failure too.
process.exit(result.status ?? 1);

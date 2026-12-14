export type ComplexSettingScalar = boolean | number | string;

export interface ComplexSettingDefinition<Value extends ComplexSettingScalar> {
	readonly defaultValue: Value;
	readonly migration: string;
	readonly parse: (stored: unknown) => Value | undefined;
}

export const INVOICE_ISSUED_EMAIL_SETTING_KEY = 'invoice_issued_email_enabled';

const COMPLEX_SETTINGS_MIGRATION = 'drizzle/0014_complex_settings.sql';

function parseBoolean(stored: unknown): boolean | undefined {
	return typeof stored === 'boolean' ? stored : undefined;
}

function booleanSetting(
	defaultValue: boolean,
	migration: string
): ComplexSettingDefinition<boolean> {
	return { defaultValue, migration, parse: parseBoolean };
}

interface ComplexSettingValues {
	readonly [INVOICE_ISSUED_EMAIL_SETTING_KEY]: boolean;
}

export type ComplexSettingKey = keyof ComplexSettingValues;

export type ComplexSettingValue<Key extends ComplexSettingKey> = ComplexSettingValues[Key];

type ComplexSettingsRegistry = {
	readonly [Key in ComplexSettingKey]: ComplexSettingDefinition<ComplexSettingValue<Key>>;
};

export const COMPLEX_SETTINGS_REGISTRY: ComplexSettingsRegistry = {
	[INVOICE_ISSUED_EMAIL_SETTING_KEY]: booleanSetting(true, COMPLEX_SETTINGS_MIGRATION)
};

export const COMPLEX_SETTING_KEYS = Object.keys(
	COMPLEX_SETTINGS_REGISTRY
) as readonly ComplexSettingKey[];

export function complexSettingDefinition<Key extends ComplexSettingKey>(
	key: Key
): ComplexSettingDefinition<ComplexSettingValue<Key>> {
	return COMPLEX_SETTINGS_REGISTRY[key];
}

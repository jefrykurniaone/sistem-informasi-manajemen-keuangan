import { eq } from 'drizzle-orm';
import type { DatabaseWriter } from '../../authz';
import { complexSettings } from '../../db/schema/complex-settings';
import {
	COMPLEX_SETTING_KEYS,
	complexSettingDefinition,
	type ComplexSettingKey,
	type ComplexSettingValue
} from './registry';

export async function overwriteComplexSetting<Key extends ComplexSettingKey>(
	db: DatabaseWriter,
	key: Key,
	value: ComplexSettingValue<Key>
): Promise<void> {
	await db.update(complexSettings).set({ value }).where(eq(complexSettings.key, key));
}

export async function restoreComplexSettingDefaults(db: DatabaseWriter): Promise<void> {
	for (const key of COMPLEX_SETTING_KEYS) {
		const value = complexSettingDefinition(key).defaultValue;
		await db
			.insert(complexSettings)
			.values({ key, value })
			.onConflictDoUpdate({ target: complexSettings.key, set: { value } });
	}
}

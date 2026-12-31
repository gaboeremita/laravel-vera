import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandingFields, hasBrandingChanges, headerLogoUrl, toBrandingForm, withLogo } from '../../resources/js/utils/branding.ts';

const saved = { name: 'Northwind', mainColor: '#1F7BFF', secondColor: null, logos: { logo: '/logo.svg', icon: '/icon.svg' } };

test('the header shows the icon first, in its dark version only on a dark theme that has one', () => {
	const logos = { logo: '/logo.svg', logoDark: '/logo-dark.svg', icon: '/icon.svg', iconDark: '/icon-dark.svg' };

	assert.equal(headerLogoUrl(logos, false), '/icon.svg');
	assert.equal(headerLogoUrl(logos, true), '/icon-dark.svg');
	assert.equal(headerLogoUrl({ ...logos, iconDark: null }, true), '/icon.svg');
	assert.equal(headerLogoUrl({ ...logos, icon: null, iconDark: null }, false), '/logo.svg');
	assert.equal(headerLogoUrl({}, true), null);
});

test('only the logos that changed are sent, a removed one as an empty string', () => {
	const form = toBrandingForm(saved);
	assert.equal(hasBrandingChanges(form, saved), false);

	const changed = withLogo(form, 'icon', null);
	assert.equal(hasBrandingChanges(changed, saved), true);
	assert.deepEqual(brandingFields(changed), {
		'branding[name]': 'Northwind',
		'branding[mainColor]': '#1F7BFF',
		'branding[secondColor]': '',
		'branding[thirdColor]': '',
		'branding[logos][icon]': '',
	});
});

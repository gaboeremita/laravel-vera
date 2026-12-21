import { LOGO_TYPES, withLogo } from '../../utils/branding.js';
import ColorField from '../common/fields/ColorField.jsx';
import FieldRow from '../common/fields/FieldRow.jsx';
import TextField from '../common/fields/TextField.jsx';
import LogoField from './LogoField.jsx';

/** The company an assistant works for, all of it optional. `branding` comes from toBrandingForm, and `onChange` gets the changed one. */
export default function BrandingFields({ branding, onChange }) {
	const set = (field) => (value) => onChange({ ...branding, [field]: value });
	const setLogo = (type) => (file) => onChange(withLogo(branding, type, file));

	return (
		<section className="@container max-w-5xl">
			<div className="space-y-1 pb-5">
				<h2 className="text-fg-1 text-lg font-semibold tracking-[0.02em]">Branding</h2>
				<p className="text-fg-3 text-xs">The company this assistant works for. Everything here is optional.</p>
			</div>

			<FieldRow title="Company" hint="The name is shown when there is no logo.">
				<div className="@md:col-span-2">
					<TextField label="Company name" value={branding.name} onChange={set('name')} />
				</div>
			</FieldRow>
			<FieldRow title="Colors" hint="Used in reports.">
				<div className="grid gap-x-6 gap-y-4 @md:col-span-2 @md:grid-cols-3">
					<ColorField label="Main color" value={branding.mainColor} onChange={set('mainColor')} />
					<ColorField label="Second color" value={branding.secondColor} onChange={set('secondColor')} />
					<ColorField label="Third color" value={branding.thirdColor} onChange={set('thirdColor')} />
				</div>
			</FieldRow>
			{LOGO_TYPES.map(({ type, darkType, label, hint }) => (
				<FieldRow key={type} title={label} hint={hint}>
					<LogoField name={label} background="light" previewUrl={branding.logos[type]} onChange={setLogo(type)} />
					<LogoField name={label} background="dark" previewUrl={branding.logos[darkType]} onChange={setLogo(darkType)} />
				</FieldRow>
			))}
		</section>
	);
}

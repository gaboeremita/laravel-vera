import { LOGO_TYPES, withLogo } from '../../utils/branding.ts';
import type { BrandingForm, BrandLogo } from '../../utils/branding.ts';
import FormSection from '../common/FormSection.tsx';
import ColorField from '../common/fields/ColorField.tsx';
import FieldRow from '../common/fields/FieldRow.tsx';
import TextField from '../common/fields/TextField.tsx';
import LogoField from './LogoField.tsx';

/** The company an assistant works for, all of it optional. `branding` comes from toBrandingForm, and `onChange` gets the changed one. */
export default function BrandingFields({ branding, onChange }: { branding: BrandingForm; onChange: (branding: BrandingForm) => void }) {
	const set = (field: 'name' | 'mainColor' | 'secondColor' | 'thirdColor') => (value: string) => onChange({ ...branding, [field]: value });
	const setLogo = (type: BrandLogo) => (file: File | null) => onChange(withLogo(branding, type, file));

	return (
		<FormSection title="Branding" hint="The company this assistant works for. Everything here is optional.">
			<div className="@container max-w-5xl">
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
			</div>
		</FormSection>
	);
}

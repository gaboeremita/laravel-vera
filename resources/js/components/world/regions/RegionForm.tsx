import { useState } from 'react';
import type { ReactNode } from 'react';
import Accordion from '../../common/Accordion.tsx';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.ts';
import SelectField from '../../common/fields/SelectField.tsx';
import TextAreaField from '../../common/fields/TextAreaField.tsx';
import TextField from '../../common/fields/TextField.tsx';
import type { Region, RegionSettings } from '../../../types/world.ts';

export interface RegionDraft extends Pick<Region, 'name' | 'slug' | 'description' | 'assistantContextPrompt' | 'npcContextPrompt'> {
	settings: RegionSettings;
	environmentUrl?: string | null;
}

interface RegionFormProps<Draft extends RegionDraft> {
	value: Draft;
	onChange: (value: Draft) => void;
	environmentFile: File | null;
	onEnvironmentChange: (file: File | null) => void;
	isSaving: boolean;
	onSubmit: () => void;
	imagesEditor: ReactNode;
	trackEditor: ReactNode;
	children: ReactNode;
}

export default function RegionForm<Draft extends RegionDraft>({ value, onChange, environmentFile, onEnvironmentChange, isSaving, onSubmit, imagesEditor, trackEditor, children }: RegionFormProps<Draft>) {
	const set = <Field extends keyof RegionDraft>(field: Field) => (fieldValue: RegionDraft[Field]) => onChange({ ...value, [field]: fieldValue });
	const [sections, setSections] = useState({ details: false, environment: false, context: false });
	const toggle = (section: keyof typeof sections) => setSections((current) => ({ ...current, [section]: !current[section] }));

	return (
		<form onSubmit={(event) => { event.preventDefault(); onSubmit(); }} className="space-y-5">
			<Accordion label="DETAILS" collapsed={sections.details} onToggle={() => toggle('details')}>
				<TextField label="Name" value={value.name} onChange={set('name')} required />
				<TextField label="Slug" value={value.slug} onChange={set('slug')} required />
				<TextAreaField label="Description" value={value.description} onChange={set('description')} required />
				<SelectField label="Theme" value={value.settings.theme} onChange={(theme) => set('settings')({ ...value.settings, theme })}>
					<option value="default">Default</option>
					<option value="terminal">Terminal</option>
					<option value="slate">Slate</option>
					<option value="grimoire">Grimoire</option>
				</SelectField>
				{imagesEditor}
				{trackEditor}
			</Accordion>
			<Accordion label="ENVIRONMENT" collapsed={sections.environment} onToggle={() => toggle('environment')}>
				<div>
					<label className={FIELD_LABEL}>Room Environment (.glb)</label>
					<input
						type="file"
						accept=".glb,model/gltf-binary"
						onChange={(event) => onEnvironmentChange(event.target.files?.[0] ?? null)}
						className="w-full text-sm text-accent file:mr-3 file:border file:border-line-1 file:bg-bg-1 file:text-fg-3 file:text-[0.65rem] file:tracking-[0.1em] file:px-3 file:py-1 file:cursor-pointer"
						required={!environmentFile && !value.environmentUrl}
					/>
					{environmentFile && <span className="text-fg-3 text-[0.65rem] mt-1 block">{environmentFile.name}</span>}
					{!environmentFile && value.environmentUrl && <a href={value.environmentUrl} className="text-info text-xs hover:text-fg-1 mt-1 block" target="_blank" rel="noreferrer">CURRENT ENVIRONMENT</a>}
				</div>
			</Accordion>
			<Accordion label="CONVERSATION CONTEXT" collapsed={sections.context} onToggle={() => toggle('context')}>
				<TextAreaField label="Companion Assistant World Context" value={value.assistantContextPrompt} onChange={set('assistantContextPrompt')} rows={4} required />
				<TextAreaField label="NPC World Context" value={value.npcContextPrompt} onChange={set('npcContextPrompt')} rows={4} required />
			</Accordion>
			{children}
			<div className="flex justify-end pt-2 pb-4">
				<button
					disabled={isSaving}
					className={`text-[0.75rem] tracking-[0.1em] px-6 py-2 transition-colors ${
						isSaving ? 'bg-bg-3 text-fg-3 cursor-default' : 'button-success cursor-pointer'
					}`}
				>
					{isSaving ? 'SAVING...' : 'SAVE REGION'}
				</button>
			</div>
		</form>
	);
}

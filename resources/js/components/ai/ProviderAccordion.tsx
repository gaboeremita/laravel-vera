import type { ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { EditedModel, EditedProvider } from '../../hooks/useProviders.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import Accordion from '../common/Accordion.tsx';
import CollapsibleSection from '../common/CollapsibleSection.tsx';
import { SaveButton } from '../common/FormButtons.tsx';
import SelectField from '../common/fields/SelectField.tsx';
import TextField from '../common/fields/TextField.tsx';
import type { ProviderPageType } from './providerTypes.ts';

interface ProviderAccordionProps {
	type: ProviderPageType;
	provider: EditedProvider;
	onUpdate: (changes: Partial<EditedProvider>) => void;
	onSave: () => void;
	onDelete: () => void;
	onAddModel: () => void;
	renderModel: (model: EditedModel) => ReactNode;
	addToast: AddToast;
}

/**
 * One provider with its models. What differs between provider types comes from
 * `type`: the extra configuration fields, the details shown above the models
 * and the accordion each model uses.
 */
export default function ProviderAccordion({ type, provider, onUpdate, onSave, onDelete, onAddModel, renderModel, addToast }: ProviderAccordionProps) {
	const { ConfigurationFields, Details } = type;

	return (
		<Accordion
			label="PROVIDER"
			title={provider.name}
			collapsed={provider.collapsed}
			onToggle={() => onUpdate({ collapsed: !provider.collapsed })}
			onDelete={onDelete}
		>
			<CollapsibleSection title="Configuration" initiallyOpen={!provider.id}>
				<TextField label="Name" value={provider.name} onChange={(name) => onUpdate({ name })} placeholder={type.examples.providerName} />
				<TextField label="URL" value={provider.url} onChange={(url) => onUpdate({ url })} placeholder={type.examples.url} />
				<TextField
					type="password"
					label="API Key"
					hint={provider.has_key && <span className="text-success">● set</span>}
					value={provider.api_key}
					onChange={(apiKey) => onUpdate({ api_key: apiKey })}
					placeholder={provider.has_key ? '••••••••  (leave blank to keep current)' : type.examples.apiKey}
				/>
				<SelectField label="Format" value={provider.format} onChange={(format) => onUpdate({ format })}>
					{Object.entries(type.formats).map(([format, label]) => <option key={format} value={format}>{label}</option>)}
				</SelectField>
				<ConfigurationFields provider={provider} onUpdate={onUpdate} />
				<div className="flex justify-end">
					<SaveButton onClick={onSave} disabled={provider.saving || !provider.name.trim() || !provider.url.trim()} className="px-6">
						{provider.saving ? 'SAVING...' : 'SAVE PROVIDER CONFIGURATION'}
					</SaveButton>
				</div>
			</CollapsibleSection>

			{Details && provider.id && <Details provider={provider} providerId={provider.id} addToast={addToast} />}

			<div className="text-line-1 text-[0.7rem]">
				─────────────────────────────────
			</div>

			<div>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
					Models ({provider.models.length})
				</span>

				<AnimatePresence initial={false}>
					{provider.models.map(renderModel)}
				</AnimatePresence>

				<button
					type="button"
					onClick={onAddModel}
					disabled={!provider.id}
					className={`w-full text-[0.75rem] tracking-[0.1em] py-3 mt-3 transition-colors border border-dashed border-line-1 ${
						provider.id ? 'text-success cursor-pointer hover:border-success/50 hover:bg-bg-1' : 'text-fg-3 cursor-default'
					}`}
				>
					+ ADD MODEL
				</button>
			</div>
		</Accordion>
	);
}

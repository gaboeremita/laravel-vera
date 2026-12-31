import SelectField from '../common/fields/SelectField.tsx';

interface ModelOption {
	id: number;
	name: string;
	supports_tools?: boolean;
}

interface ModelProvider {
	id: number;
	name: string;
	models: ModelOption[];
}

interface ModelSelectProps {
	label: string;
	hint?: string;
	emptyLabel: string;
	providers: ModelProvider[];
	value: number | null;
	onChange: (id: number | null) => void;
	requiresTools?: boolean;
	describe?: (model: ModelOption) => string;
}

export default function ModelSelect({ label, hint, emptyLabel, providers, value, onChange, requiresTools = false, describe }: ModelSelectProps) {
	return (
		<SelectField label={label} hint={hint} value={value} onChange={(id: string) => onChange(id === '' ? null : Number(id))}>
			<option value="">{emptyLabel}</option>
			{providers.map((provider) => (
				<optgroup key={provider.id} label={provider.name}>
					{provider.models.map((model) => {
						const disabled = requiresTools && !model.supports_tools;
						return (
							<option key={model.id} value={model.id} disabled={disabled}>
								{model.name}{disabled ? ' (no tool calling)' : describe?.(model)}
							</option>
						);
					})}
				</optgroup>
			))}
		</SelectField>
	);
}

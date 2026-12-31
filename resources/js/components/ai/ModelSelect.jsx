import SelectField from '../common/fields/SelectField.jsx';

export default function ModelSelect({ label, hint, emptyLabel, providers, value, onChange, requiresTools = false, describe }) {
	return (
		<SelectField label={label} hint={hint} value={value} onChange={(id) => onChange(id ? Number(id) : null)}>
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

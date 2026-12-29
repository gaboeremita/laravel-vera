import SelectField from '../common/fields/SelectField.jsx';

/**
 * Picks one model, grouped by provider.
 *
 * @param {function} describe - (model) => text added after a model's name
 * @param {function} isDisabled - (model) => whether the model can't be picked
 */
export default function ModelSelect({ label, hint, emptyLabel, providers, value, onChange, describe = () => '', isDisabled = () => false }) {
	return (
		<SelectField label={label} hint={hint} value={value} onChange={(id) => onChange(id ? Number(id) : null)}>
			<option value="">{emptyLabel}</option>
			{providers.map((provider) => (
				<optgroup key={provider.id} label={provider.name}>
					{provider.models.map((model) => (
						<option key={model.id} value={model.id} disabled={isDisabled(model)}>{model.name}{describe(model)}</option>
					))}
				</optgroup>
			))}
		</SelectField>
	);
}

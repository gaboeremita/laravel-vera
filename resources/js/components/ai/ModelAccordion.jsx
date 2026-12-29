import { FIELD_LABEL } from '../../utils/formFieldStyles.js';
import JsonField from '../common/fields/JsonField.jsx';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import TextField from '../common/fields/TextField.jsx';
import ModelFrame, { SaveModelButton } from './ModelFrame.jsx';
import SchemaForm from './SchemaForm.jsx';

export default function ModelAccordion({ type, provider, model, isActive, onUpdate, onSave, onDelete, onSelect, onDeselect }) {
	const { ModelFields } = type;
	const schema = provider.config_schema ?? [];

	return (
		<ModelFrame
			model={model}
			isActive={isActive}
			onUpdate={onUpdate}
			onDelete={onDelete}
			onDeselect={onDeselect}
			actions={model.id && !isActive ? (
				<button
					type="button"
					onClick={onSelect}
					className="text-[0.65rem] tracking-[0.1em] px-3 py-1 transition-colors button-primary cursor-pointer"
				>
					SELECT
				</button>
			) : null}
		>
			<TextField label="Model Name" value={model.name} onChange={(name) => onUpdate({ name })} placeholder={type.examples.modelName} />
			<TextField label="Endpoint" value={model.endpoint} onChange={(endpoint) => onUpdate({ endpoint })} placeholder={type.examples.endpoint} />
			{ModelFields && <ModelFields model={model} onUpdate={onUpdate} />}
			<TextAreaField
				label="Model Prompt"
				hint="optional"
				value={model.prompt}
				onChange={(prompt) => onUpdate({ prompt })}
				placeholder="Instructions specific to this model..."
			/>
			{schema.length > 0 ? (
				<div>
					<span className={FIELD_LABEL}>Config</span>
					<SchemaForm schema={schema} config={model.config} onChange={(config) => onUpdate({ config })} />
				</div>
			) : (
				<JsonField label="Config" hint="JSON, optional" value={model.config} onChange={(config) => onUpdate({ config })} />
			)}
			<JsonField
				label="Additional Config"
				hint="JSON, optional"
				value={model.additional_config}
				onChange={(config) => onUpdate({ additional_config: config })}
			/>
			<SaveModelButton model={model} onSave={onSave} />
		</ModelFrame>
	);
}

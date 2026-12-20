import { FIELD_LABEL } from '../../utils/formFieldStyles.js';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import SchemaEditor from './SchemaEditor.jsx';

export default function PromptAndSchemaFields({ provider, onUpdate }) {
	return (
		<>
			<TextAreaField
				label="Provider Prompt"
				hint="optional"
				value={provider.prompt}
				onChange={(prompt) => onUpdate({ prompt })}
				placeholder="Instructions injected for all models under this provider..."
			/>
			<div>
				<span className={FIELD_LABEL}>Config Schema</span>
				<SchemaEditor schema={provider.config_schema} onChange={(schema) => onUpdate({ config_schema: schema })} />
			</div>
		</>
	);
}

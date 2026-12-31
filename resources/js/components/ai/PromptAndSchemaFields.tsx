import { FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import TextAreaField from '../common/fields/TextAreaField.tsx';
import type { ProviderFieldsProps } from './providerTypes.ts';
import SchemaEditor from './SchemaEditor.tsx';

export default function PromptAndSchemaFields({ provider, onUpdate }: ProviderFieldsProps) {
	return (
		<>
			<TextAreaField
				label="Provider Prompt"
				hint="optional"
				value={typeof provider.prompt === 'string' ? provider.prompt : null}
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

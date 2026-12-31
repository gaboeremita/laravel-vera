import CheckboxField from '../common/fields/CheckboxField.tsx';
import NumberField from '../common/fields/NumberField.tsx';
import TextField from '../common/fields/TextField.tsx';

import type { ModelFieldsProps } from './providerTypes.ts';

export default function LlmModelFields({ model, onUpdate }: ModelFieldsProps) {
	return (
		<>
			<TextField
				label="Thinking Key"
				hint="optional"
				value={model.thinking_key}
				onChange={(key) => onUpdate({ thinking_key: key })}
				placeholder="e.g. reasoning, reasoning_content"
			/>
			<CheckboxField label="Supports Tool Calling" checked={model.supports_tools} onChange={(checked) => onUpdate({ supports_tools: checked })} />
			<CheckboxField label="Send cache marks" checked={model.cache_marks} onChange={(checked) => onUpdate({ cache_marks: checked })} />
			<TextField
				label="Conversation ID field"
				hint="optional"
				value={model.conversation_key_field}
				onChange={(field) => onUpdate({ conversation_key_field: field })}
				placeholder="e.g. session_id, prompt_cache_key"
			/>
			<NumberField
				label="Context size in tokens"
				hint="optional: makes room in long conversations by leaving out old tool results"
				value={model.context_size}
				onChange={(size) => onUpdate({ context_size: size })}
				min="1000"
				placeholder="e.g. 200000"
			/>
		</>
	);
}

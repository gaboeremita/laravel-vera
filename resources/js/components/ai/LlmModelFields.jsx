import CheckboxField from '../common/fields/CheckboxField.jsx';
import TextField from '../common/fields/TextField.jsx';

export default function LlmModelFields({ model, onUpdate }) {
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
		</>
	);
}

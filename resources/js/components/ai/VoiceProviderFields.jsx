import { route } from 'ziggy-js';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import VoicePromptEditor from './VoicePromptEditor.jsx';

const URL_PATTERN = /(https?:\/\/[^\s]+)/g;

function linkify(text) {
	// split() on a capturing group puts the matches at odd indices
	return text.split(URL_PATTERN).map((part, index) =>
		index % 2 === 1 ? (
			<a key={index} href={part} target="_blank" rel="noopener noreferrer" className="text-accent underline hover:text-accent/80">
				{part}
			</a>
		) : part
	);
}

export function VoiceProviderConfiguration({ provider, onUpdate }) {
	return (
		<TextAreaField
			label="Instructions"
			hint="optional, shown above this provider's models"
			value={provider.instructions}
			onChange={(instructions) => onUpdate({ instructions })}
			placeholder="Setup notes shown to whoever picks this provider..."
		/>
	);
}

export function VoiceProviderDetails({ provider, addToast }) {
	return (
		<>
			{provider.instructions && (
				<pre className="text-fg-2 text-[0.7rem] leading-relaxed border-l-2 border-line-1 pl-3 whitespace-pre-wrap font-mono">
					{linkify(provider.instructions)}
				</pre>
			)}
			<VoicePromptEditor
				label="Provider Prompt"
				hint="injected into voice-mode conversations while this provider is active"
				prompt={provider.prompt}
				url={route('voice-providers.update', { provider: provider.id })}
				addToast={addToast}
			/>
		</>
	);
}

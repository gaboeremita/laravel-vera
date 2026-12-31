import { route } from 'ziggy-js';
import Accordion from '../common/Accordion.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import type { DirectMessages } from '../../hooks/useDiscordSettings.ts';
import usePromptTree from '../../hooks/usePromptTree.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';

interface DiscordDmAccordionProps {
	dm: DirectMessages;
	collapsed: boolean;
	onToggle: () => void;
	assistantId: number | string;
	addToast: AddToast;
}

export default function DiscordDmAccordion({ dm, collapsed, onToggle, assistantId, addToast }: DiscordDmAccordionProps) {
	const promptTree = usePromptTree(dm.prompt, {
		onSave: async (sections) => readJson(await api.put(route('discord.channels.updatePrompt', { assistant: assistantId, channelId: dm.id }), { prompt: sections })),
		addToast,
	});

	return (
		<Accordion
			label="DM"
			title={dm.name}
			collapsed={collapsed}
			onToggle={onToggle}
		>
			<div>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
					DM Prompt
					<span className="text-fg-3 ml-2 normal-case">injected only when replying in this DM</span>
				</span>
				<div className="mt-2">
					<PromptTreeEditor promptTree={promptTree} />
				</div>
			</div>
		</Accordion>
	);
}

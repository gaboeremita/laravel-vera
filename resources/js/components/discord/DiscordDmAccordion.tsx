import Accordion from '../common/Accordion.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import useDiscordPrompt from '../../hooks/useDiscordPrompt.ts';
import type { DirectMessages } from '../../store/discord.ts';

interface DiscordDmAccordionProps {
	dm: DirectMessages;
	collapsed: boolean;
	onToggle: () => void;
	assistantId: number;
}

export default function DiscordDmAccordion({ dm, collapsed, onToggle, assistantId }: DiscordDmAccordionProps) {
	const promptTree = useDiscordPrompt({ assistantId, place: 'channel', id: dm.id }, dm.prompt);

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

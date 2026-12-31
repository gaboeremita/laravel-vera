import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import Accordion from '../common/Accordion.tsx';
import DiscordChannelAccordion from './DiscordChannelAccordion.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import useDiscordPrompt from '../../hooks/useDiscordPrompt.ts';
import type { Guild } from '../../store/discord.ts';

interface DiscordServerAccordionProps {
	guild: Guild;
	collapsed: boolean;
	onToggle: () => void;
	assistantId: number;
}

export default function DiscordServerAccordion({ guild, collapsed, onToggle, assistantId }: DiscordServerAccordionProps) {
	const [collapsedChannels, setCollapsedChannels] = useState<Record<string, boolean>>({});

	const promptTree = useDiscordPrompt({ assistantId, place: 'server', id: guild.id }, guild.prompt);

	return (
		<Accordion
			label="SERVER"
			title={guild.name}
			collapsed={collapsed}
			onToggle={onToggle}
		>
			<div>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
					Server Prompt
					<span className="text-fg-3 ml-2 normal-case">injected whenever replying anywhere in this server</span>
				</span>
				<div className="mt-2">
					<PromptTreeEditor promptTree={promptTree} />
				</div>
			</div>

			<div>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
					Channels ({guild.channels.length})
				</span>

				<AnimatePresence initial={false}>
					{guild.channels.map((channel) => (
						<DiscordChannelAccordion
							key={channel.id}
							channel={channel}
							collapsed={collapsedChannels[channel.id] ?? true}
							onToggle={() =>
								setCollapsedChannels((prev) => ({ ...prev, [channel.id]: !(prev[channel.id] ?? true) }))
							}
							assistantId={assistantId}
						/>
					))}
				</AnimatePresence>
			</div>
		</Accordion>
	);
}

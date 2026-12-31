import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { route } from 'ziggy-js';
import Accordion from '../common/Accordion.tsx';
import DiscordChannelAccordion from './DiscordChannelAccordion.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import type { Guild, GuildChannel, TriggerMode } from '../../hooks/useDiscordSettings.ts';
import usePromptTree from '../../hooks/usePromptTree.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';

interface DiscordServerAccordionProps {
	guild: Guild;
	collapsed: boolean;
	onToggle: () => void;
	onTriggerModeChange: (guild: Guild, channel: GuildChannel, triggerMode: TriggerMode) => unknown;
	assistantId: number | string;
	addToast: AddToast;
}

export default function DiscordServerAccordion({ guild, collapsed, onToggle, onTriggerModeChange, assistantId, addToast }: DiscordServerAccordionProps) {
	const [collapsedChannels, setCollapsedChannels] = useState<Record<string, boolean>>({});

	const promptTree = usePromptTree(guild.prompt, {
		onSave: async (sections) => readJson(await api.put(route('discord.servers.updatePrompt', { assistant: assistantId, guildId: guild.id }), { prompt: sections })),
		addToast,
	});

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
							guild={guild}
							triggerMode={channel.trigger_mode ?? 'off'}
							collapsed={collapsedChannels[channel.id] ?? true}
							onToggle={() =>
								setCollapsedChannels((prev) => ({ ...prev, [channel.id]: !(prev[channel.id] ?? true) }))
							}
							onTriggerModeChange={onTriggerModeChange}
							assistantId={assistantId}
							addToast={addToast}
						/>
					))}
				</AnimatePresence>
			</div>
		</Accordion>
	);
}

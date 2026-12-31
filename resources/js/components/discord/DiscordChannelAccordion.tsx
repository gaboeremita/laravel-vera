import { route } from 'ziggy-js';
import Accordion from '../common/Accordion.tsx';
import SelectField from '../common/fields/SelectField.tsx';
import StatusBadge from '../common/StatusBadge.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import type { Guild, GuildChannel, TriggerMode } from '../../hooks/useDiscordSettings.ts';
import usePromptTree from '../../hooks/usePromptTree.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';

interface DiscordChannelAccordionProps {
	channel: GuildChannel;
	guild: Guild;
	triggerMode: TriggerMode;
	collapsed: boolean;
	onToggle: () => void;
	onTriggerModeChange: (guild: Guild, channel: GuildChannel, triggerMode: TriggerMode) => unknown;
	assistantId: number | string;
	addToast: AddToast;
}

const TRIGGER_MODES: { value: TriggerMode; label: string }[] = [
	{ value: 'off', label: 'OFF' },
	{ value: 'always', label: 'ALWAYS' },
	{ value: 'mention', label: 'ON MENTION' },
	{ value: 'mentioned_by_name', label: 'MENTIONED BY NAME' },
];

export default function DiscordChannelAccordion({
	channel,
	guild,
	triggerMode,
	collapsed,
	onToggle,
	onTriggerModeChange,
	assistantId,
	addToast,
}: DiscordChannelAccordionProps) {
	const promptTree = usePromptTree(channel.prompt, {
		onSave: async (sections) => readJson(await api.put(route('discord.channels.updatePrompt', { assistant: assistantId, channelId: channel.id }), { prompt: sections })),
		addToast,
	});

	return (
		<Accordion
			label="CHANNEL"
			title={`#${channel.name}`}
			collapsed={collapsed}
			onToggle={onToggle}
			badge={triggerMode !== 'off' ? (
				<StatusBadge>{triggerMode}</StatusBadge>
			) : null}
		>
			<SelectField label="Respond" value={triggerMode} onChange={(mode) => onTriggerModeChange(guild, channel, mode)}>
				{TRIGGER_MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
			</SelectField>

			<div>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
					Channel Prompt
					<span className="text-fg-3 ml-2 normal-case">injected only when replying in this channel — set a trigger mode above first</span>
				</span>
				<div className="mt-2">
					<PromptTreeEditor promptTree={promptTree} />
				</div>
			</div>
		</Accordion>
	);
}

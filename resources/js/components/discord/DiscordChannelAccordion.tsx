import Accordion from '../common/Accordion.tsx';
import SelectField from '../common/fields/SelectField.tsx';
import StatusBadge from '../common/StatusBadge.tsx';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';
import useDiscordPrompt from '../../hooks/useDiscordPrompt.ts';
import { useUpdateChannelTriggerMutation } from '../../store/discord.ts';
import type { GuildChannel, TriggerMode } from '../../store/discord.ts';

interface DiscordChannelAccordionProps {
	channel: GuildChannel;
	collapsed: boolean;
	onToggle: () => void;
	assistantId: number;
}

const TRIGGER_MODES: { value: TriggerMode; label: string }[] = [
	{ value: 'off', label: 'OFF' },
	{ value: 'always', label: 'ALWAYS' },
	{ value: 'mention', label: 'ON MENTION' },
	{ value: 'mentioned_by_name', label: 'MENTIONED BY NAME' },
];

export default function DiscordChannelAccordion({ channel, collapsed, onToggle, assistantId }: DiscordChannelAccordionProps) {
	const promptTree = useDiscordPrompt({ assistantId, place: 'channel', id: channel.id }, channel.prompt);
	const [updateChannelTrigger] = useUpdateChannelTriggerMutation();
	const triggerMode = channel.trigger_mode ?? 'off';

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
			<SelectField label="Respond" value={triggerMode} onChange={(mode) => void updateChannelTrigger({ assistantId, channelId: channel.id, triggerMode: mode })}>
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

import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import { reportChange } from '../utils/reportChange.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

export type TriggerMode = 'off' | 'always' | 'mention' | 'mentioned_by_name';

export type VoiceResponseMode = 'both' | 'voiceOnly' | 'textOnly';

export interface DirectMessages {
	id: string;
	name: string;
	prompt: PromptSections;
}

export interface GuildChannel extends DirectMessages {
	trigger_mode: TriggerMode;
}

export interface Guild {
	id: string;
	name: string;
	prompt: PromptSections;
	channels: GuildChannel[];
}

interface Discovery {
	guilds?: Guild[];
	dms?: DirectMessages[];
	message?: string;
}

interface DiscordSettings {
	guilds: Guild[];
	dms: DirectMessages[];
	discoveryError: string | null;
	voiceResponseMode: VoiceResponseMode;
}

interface EditedDiscordSettings extends DiscordSettings {
	isLoading: boolean;
	setChannelTrigger: (guild: Guild, channel: GuildChannel, triggerMode: TriggerMode) => Promise<void | null>;
	updateVoiceResponseMode: (voiceResponseMode: VoiceResponseMode) => Promise<void | null>;
}

const NO_SETTINGS: DiscordSettings = { guilds: [], dms: [], discoveryError: null, voiceResponseMode: 'both' };

/** The assistant's Discord servers, direct messages and reply settings. Each change is saved at once. */
export default function useDiscordSettings(addToast: AddToast, assistantId: number | string): EditedDiscordSettings {
	const load = useCallback(async (): Promise<DiscordSettings> => {
		const [discovery, settings] = await Promise.all([
			api.get(route('discord.discovery', { assistant: assistantId })).then((response) => readJson<Discovery>(response)),
			api.get(route('settings.show', { assistant: assistantId })).then((response) => readJson<{ discordVoiceResponseMode?: VoiceResponseMode }>(response)),
		]);
		return {
			guilds: discovery.guilds ?? [],
			dms: discovery.dms ?? [],
			discoveryError: discovery.guilds?.length ? null : (discovery.message ?? null),
			voiceResponseMode: settings.discordVoiceResponseMode ?? 'both',
		};
	}, [assistantId]);
	const { data, setData, isLoading } = useServerData(load, { initial: NO_SETTINGS, failure: 'Failed to load Discord settings', addToast });

	const setChannelTrigger = (guild: Guild, channel: GuildChannel, triggerMode: TriggerMode) => reportChange(addToast, { success: 'Channel updated', failure: 'Failed to update channel' }, async () => {
		await ensureOk(await api.put(route('discord.channels.update', { assistant: assistantId, channelId: channel.id }), { triggerMode }));
		const withTrigger = (channels: GuildChannel[]) => channels.map((item) => (item.id === channel.id ? { ...item, trigger_mode: triggerMode } : item));
		setData((current) => ({ ...current, guilds: current.guilds.map((item) => (item.id === guild.id ? { ...item, channels: withTrigger(item.channels) } : item)) }));
	});

	const updateVoiceResponseMode = (voiceResponseMode: VoiceResponseMode) => reportChange(addToast, { success: 'Voice response mode updated', failure: 'Failed to update voice response mode' }, async () => {
		const show = (mode: VoiceResponseMode) => setData((current) => ({ ...current, voiceResponseMode: mode }));
		show(voiceResponseMode);
		try {
			await ensureOk(await api.put(route('settings.update', { assistant: assistantId }), { discordVoiceResponseMode: voiceResponseMode }));
		} catch (error) {
			show(data.voiceResponseMode);
			throw error;
		}
	});

	return { ...data, isLoading, setChannelTrigger, updateVoiceResponseMode };
}

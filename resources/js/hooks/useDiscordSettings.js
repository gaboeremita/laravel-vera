import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import useServerData from './useServerData.js';

const NO_SETTINGS = { guilds: [], dms: [], discoveryError: null, voiceResponseMode: 'both' };

/** The assistant's Discord servers, direct messages and reply settings. Each change is saved at once. */
export default function useDiscordSettings(addToast, assistantId) {
	const load = useCallback(async () => {
		const [discovery, settings] = await Promise.all([
			api.get(route('discord.discovery', { assistant: assistantId })).then(readJson),
			api.get(route('settings.show', { assistant: assistantId })).then(readJson),
		]);
		return {
			guilds: discovery.guilds ?? [],
			dms: discovery.dms ?? [],
			discoveryError: discovery.guilds?.length ? null : (discovery.message ?? null),
			voiceResponseMode: settings.discordVoiceResponseMode ?? 'both',
		};
	}, [assistantId]);
	const { data, setData, isLoading } = useServerData(load, { initial: NO_SETTINGS, failure: 'Failed to load Discord settings', addToast });

	const setChannelTrigger = (guild, channel, triggerMode) => reportChange(addToast, { success: 'Channel updated', failure: 'Failed to update channel' }, async () => {
		await ensureOk(await api.put(route('discord.channels.update', { assistant: assistantId, channelId: channel.id }), { triggerMode }));
		const withTrigger = (channels) => channels.map((item) => (item.id === channel.id ? { ...item, trigger_mode: triggerMode } : item));
		setData((current) => ({ ...current, guilds: current.guilds.map((item) => (item.id === guild.id ? { ...item, channels: withTrigger(item.channels) } : item)) }));
	});

	const updateVoiceResponseMode = (voiceResponseMode) => reportChange(addToast, { success: 'Voice response mode updated', failure: 'Failed to update voice response mode' }, async () => {
		const show = (mode) => setData((current) => ({ ...current, voiceResponseMode: mode }));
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

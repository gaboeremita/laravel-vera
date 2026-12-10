import { useState, useEffect } from 'react';
import { api } from '../utils/api.js';
import { route } from 'ziggy-js';

/**
 * Trigger-mode changes save immediately, matching how voice-model selection
 * works on the Voice page — no separate batched "Save" button here.
 */
export default function useDiscordSettings(addToast, assistantId) {
	const [guilds, setGuilds] = useState([]);
	const [dms, setDms] = useState([]);
	const [isLoading, setIsLoading] = useState(true);
	const [discoveryError, setDiscoveryError] = useState(null);
	const [voiceResponseMode, setVoiceResponseMode] = useState('both');

	useEffect(() => {
		const load = async () => {
			try {
				const [discoveryRes, settingsRes] = await Promise.all([
					api.get(route('discord.discovery', { assistant: assistantId })),
					api.get(route('settings.show', { assistant: assistantId })),
				]);
				const discoveryData = await discoveryRes.json();
				const settingsData = await settingsRes.json();

				setGuilds(discoveryData.guilds ?? []);
				setDms(discoveryData.dms ?? []);
				setDiscoveryError(discoveryData.guilds?.length ? null : (discoveryData.message ?? null));
				setVoiceResponseMode(settingsData.discordVoiceResponseMode ?? 'both');
			} catch {
				addToast('Failed to load Discord settings', 'error');
			} finally {
				setIsLoading(false);
			}
		};
		void load();
	}, [assistantId, addToast]);

	const setChannelTrigger = async (guild, channel, triggerMode) => {
		try {
			const res = await api.put(route('discord.channels.update', { assistant: assistantId, channelId: channel.id }), { triggerMode });
			if (!res.ok) throw new Error('Save failed');

			setGuilds((prev) =>
				prev.map((g) =>
					g.id !== guild.id
						? g
						: {
							...g,
							channels: g.channels.map((c) =>
								c.id === channel.id ? { ...c, trigger_mode: triggerMode } : c
							),
						}
				)
			);
			addToast('Channel updated', 'success');
		} catch {
			addToast('Failed to update channel', 'error');
		}
	};

	const updateVoiceResponseMode = async (mode) => {
		const previous = voiceResponseMode;
		setVoiceResponseMode(mode);
		try {
			const res = await api.put(route('settings.update', { assistant: assistantId }), { discordVoiceResponseMode: mode });
			if (!res.ok) throw new Error('Save failed');
			addToast('Voice response mode updated', 'success');
		} catch {
			setVoiceResponseMode(previous);
			addToast('Failed to update voice response mode', 'error');
		}
	};

	return { guilds, dms, isLoading, discoveryError, setChannelTrigger, voiceResponseMode, updateVoiceResponseMode };
}

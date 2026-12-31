import { route } from 'ziggy-js';
import type { PromptSections } from '../utils/promptTree.ts';
import { serverApi } from './serverApi.ts';

export type TriggerMode = 'off' | 'always' | 'mention' | 'mentioned_by_name';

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

/** What an assistant's bot sees on Discord. `message` says why there is nothing. */
interface Discovery {
	guilds?: Guild[];
	dms?: DirectMessages[];
	message?: string;
}

interface TriggerUpdate {
	assistantId: number;
	channelId: string;
	triggerMode: TriggerMode;
}

/** Where on Discord a prompt is for. Direct messages are a channel. */
export interface DiscordPlace {
	assistantId: number;
	place: 'server' | 'channel';
	id: string;
}

const discordApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		discordDiscovery: build.query<Discovery, number>({
			query: (assistant) => ({ url: route('discord.discovery', { assistant }), failure: 'Failed to load Discord settings' }),
			providesTags: ['DiscordDiscovery'],
		}),
		/** The change shows at once, and the channels are read again to show what the server has. */
		updateChannelTrigger: build.mutation<unknown, TriggerUpdate>({
			query: ({ assistantId, channelId, triggerMode }) => ({ url: route('discord.channels.update', { assistant: assistantId, channelId }), method: 'PUT', body: { triggerMode }, success: 'Channel updated', failure: 'Failed to update channel' }),
			onQueryStarted: ({ assistantId, channelId, triggerMode }, { dispatch }) => {
				dispatch(discordApi.util.updateQueryData('discordDiscovery', assistantId, ({ guilds = [] }) => {
					const channel = guilds.flatMap(({ channels }) => channels).find(({ id }) => id === channelId);
					if (channel) channel.trigger_mode = triggerMode;
				}));
			},
			invalidatesTags: ['DiscordDiscovery'],
		}),
		saveDiscordPrompt: build.mutation<unknown, DiscordPlace & { sections: PromptSections }>({
			query: ({ assistantId, place, id, sections }) => ({
				url: place === 'server'
					? route('discord.servers.updatePrompt', { assistant: assistantId, guildId: id })
					: route('discord.channels.updatePrompt', { assistant: assistantId, channelId: id }),
				method: 'PUT',
				body: { prompt: sections },
				success: 'Prompt saved',
				failure: 'Failed to save prompt',
			}),
		}),
	}),
});

export const { useDiscordDiscoveryQuery, useUpdateChannelTriggerMutation, useSaveDiscordPromptMutation } = discordApi;

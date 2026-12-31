import { route } from 'ziggy-js';
import type { Assistant, AssistantKind, PortraitType } from '../types/assistants.ts';
import { toFormData } from '../utils/api.ts';
import type { AssistantBody } from '../utils/assistantBody.ts';
import type { AssistantPayload } from '../utils/assistantDetails.ts';
import type { RequestMessages } from './requestServer.ts';
import { serverApi } from './serverApi.ts';

/** An assistant as its card shows it. */
export interface AssistantSummary {
	id: number;
	name: string;
	slug: string;
	description: string | null;
	kind: AssistantKind;
	body: AssistantBody;
	portrait_type: PortraitType;
	vrm_url: string | null;
	image_url: string | null;
	conversations_count?: number;
	last_activity?: string | null;
}

/** The files of a 3D avatar: its model, the low-detail version of it and the picture in the assistants menu. */
type AvatarFile = keyof typeof AVATAR_FILES;

interface AvatarFileChange {
	assistantId: number;
	messages?: RequestMessages;
}

const AVATAR_FILES = {
	model: { routeName: 'assistants.vrm', field: 'vrm' },
	lowDetailModel: { routeName: 'assistants.vrm.lod', field: 'vrm' },
	cardImage: { routeName: 'assistants.image', field: 'image' },
} as const;

export const assistantsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		assistants: build.query<AssistantSummary[], void>({
			query: () => ({ url: route('assistants.index'), failure: 'Failed to load assistants' }),
			providesTags: ['Assistant'],
		}),
		npcs: build.query<AssistantSummary[], void>({
			query: () => ({ url: route('npcs.index'), failure: 'Failed to load NPCs' }),
			providesTags: ['Assistant'],
		}),
		assistant: build.query<Assistant, number>({
			query: (assistant) => ({ url: route('assistants.show', { assistant }), failure: 'Failed to load the assistant' }),
			providesTags: ['Assistant'],
		}),
		createAssistant: build.mutation<{ id: number }, { kind: AssistantKind; form: FormData }>({
			query: ({ kind, form }) => (kind === 'world_npc'
				? { url: route('npcs.store'), method: 'POST', body: form, failure: 'Failed to create the NPC' }
				: { url: route('assistants.store'), method: 'POST', body: form, failure: 'Failed to create the assistant' }),
			invalidatesTags: ['Assistant'],
		}),
		updateAssistant: build.mutation<unknown, { assistantId: number; payload: AssistantPayload }>({
			query: ({ assistantId, payload }) => ({ url: route('assistants.update', { assistant: assistantId }), method: 'PATCH', body: payload }),
			invalidatesTags: ['Assistant'],
		}),
		deleteAssistant: build.mutation<unknown, number>({
			query: (assistant) => ({ url: route('assistants.destroy', { assistant }), method: 'DELETE', success: 'Assistant deleted', failure: 'Failed to delete assistant' }),
			invalidatesTags: ['Assistant'],
		}),
		deleteNpc: build.mutation<unknown, number>({
			query: (npc) => ({ url: route('npcs.destroy', { npc }), method: 'DELETE', success: 'NPC deleted', failure: 'Failed to delete NPC' }),
			invalidatesTags: ['Assistant'],
		}),
		uploadAvatarFile: build.mutation<unknown, AvatarFileChange & { kind: AvatarFile; file: File }>({
			query: ({ assistantId, kind, file, messages }) => {
				const { routeName, field } = AVATAR_FILES[kind];
				return { url: route(`${routeName}.store`, { assistant: assistantId }), method: 'POST', body: toFormData({ [field]: file }), ...messages };
			},
			invalidatesTags: ['Assistant'],
		}),
		deleteAvatarFile: build.mutation<unknown, AvatarFileChange & { kind: Exclude<AvatarFile, 'cardImage'> }>({
			query: ({ assistantId, kind, messages }) => ({ url: route(`${AVATAR_FILES[kind].routeName}.destroy`, { assistant: assistantId }), method: 'DELETE', ...messages }),
			invalidatesTags: ['Assistant'],
		}),
	}),
});

export const {
	useAssistantsQuery,
	useNpcsQuery,
	useAssistantQuery,
	useCreateAssistantMutation,
	useUpdateAssistantMutation,
	useDeleteAssistantMutation,
	useDeleteNpcMutation,
	useUploadAvatarFileMutation,
	useDeleteAvatarFileMutation,
} = assistantsApi;

import { route } from 'ziggy-js';
import type { AssistantKind, PortraitType } from '../types/assistants.ts';
import { api, ensureOk, readJson } from '../utils/api.ts';
import type { AssistantBody } from '../utils/assistantBody.ts';
import { reportChange } from '../utils/reportChange.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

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

interface Assistants {
	assistants: AssistantSummary[];
	isLoading: boolean;
	deleteAssistant: (id: number) => Promise<void | null>;
}

const loadAssistants = async () => readJson<AssistantSummary[]>(await api.get(route('assistants.index')));

export default function useAssistants(addToast: AddToast): Assistants {
	const { data: assistants, setData: setAssistants, isLoading } = useServerData(loadAssistants, { initial: [], failure: 'Failed to load assistants', addToast });

	const deleteAssistant = (id: number) => reportChange(addToast, { success: 'Assistant deleted', failure: 'Failed to delete assistant' }, async () => {
		await ensureOk(await api.delete(route('assistants.destroy', { assistant: id })));
		setAssistants((current) => current.filter((assistant) => assistant.id !== id));
	});

	return { assistants, isLoading, deleteAssistant };
}

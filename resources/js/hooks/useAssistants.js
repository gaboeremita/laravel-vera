import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import useServerData from './useServerData.js';

const loadAssistants = async () => readJson(await api.get(route('assistants.index')));

export default function useAssistants(addToast) {
	const { data: assistants, setData: setAssistants, isLoading } = useServerData(loadAssistants, { initial: [], failure: 'Failed to load assistants', addToast });

	const deleteAssistant = (id) => reportChange(addToast, { success: 'Assistant deleted', failure: 'Failed to delete assistant' }, async () => {
		await ensureOk(await api.delete(route('assistants.destroy', { assistant: id })));
		setAssistants((current) => current.filter((assistant) => assistant.id !== id));
	});

	return { assistants, isLoading, deleteAssistant };
}

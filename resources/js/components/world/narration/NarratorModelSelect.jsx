import { useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import useServerData from '../../../hooks/useServerData.js';
import { api, readJson } from '../../../utils/api.js';
import ModelSelect from '../../ai/ModelSelect.jsx';

const loadProviders = async () => readJson(await api.get(route('ai-providers.index')));

/** Picks which of the user's models narrates objects and items in this world. */
export default function NarratorModelSelect({ value, onChange }) {
	const { addToast } = useOutletContext();
	const { data: providers } = useServerData(loadProviders, { initial: [], failure: 'Failed to load the narrator models', addToast });

	return (
		<ModelSelect
			label="Narrator model"
			hint="(judges and narrates objects and items; needs tool calling)"
			emptyLabel="— the app's default model —"
			providers={providers}
			value={value}
			onChange={onChange}
			describe={(model) => (model.supports_tools ? '' : ' (no tool calling)')}
			isDisabled={(model) => !model.supports_tools}
		/>
	);
}

import { useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import useServerData from '../../hooks/useServerData.js';
import { api, readJson } from '../../utils/api.js';
import ModelSelect from './ModelSelect.jsx';

const loadProviders = async () => readJson(await api.get(route('ai-providers.index')));

/** Picks one of the user's models among the ones that can call tools. */
export default function ToolModelSelect(select) {
	const { addToast } = useOutletContext();
	const { data: providers } = useServerData(loadProviders, { initial: [], failure: 'Failed to load the models', addToast });

	return (
		<ModelSelect
			{...select}
			providers={providers}
			describe={(model) => (model.supports_tools ? '' : ' (no tool calling)')}
			isDisabled={(model) => !model.supports_tools}
		/>
	);
}

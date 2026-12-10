import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../../../utils/api.js';
import ModelSelect from '../../ai/ModelSelect.jsx';

/** Picks which of the user's models narrates objects and items in this world. */
export default function NarratorModelSelect({ value, onChange }) {
	const { addToast } = useOutletContext();
	const [providers, setProviders] = useState([]);

	useEffect(() => {
		let active = true;
		const load = async () => {
			try {
				const loaded = await readJson(await api.get(route('ai-providers.index')));
				if (active) setProviders(loaded);
			} catch (error) {
				if (active) addToast(error.message || 'Failed to load the narrator models', 'error');
			}
		};
		void load();
		return () => { active = false; };
	}, [addToast]);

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

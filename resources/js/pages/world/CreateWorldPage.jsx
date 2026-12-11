import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { reportChange } from '../../utils/reportChange.js';
import Header from '../../components/Header.jsx';
import WorldForm from '../../components/world/WorldForm.jsx';
import { toSentimentPayload } from '../../utils/sentiments.js';

export default function CreateWorldPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const [value, setValue] = useState({ name: '', slug: '', description: '', assistantContextPrompt: '', npcContextPrompt: '', sentimentDefinitions: [] });
	const [isSaving, setIsSaving] = useState(false);

	const save = () => reportChange(addToast, { failure: 'Failed to create world', setIsBusy: setIsSaving }, async () => {
		const payload = { ...value, creatorPassword: value.creatorPassword || null, sentimentDefinitions: toSentimentPayload(value.sentimentDefinitions) };
		const world = await readJson(await api.post(route('worlds.store'), payload));
		navigate(`/worlds/${world.id}/edit`);
	});

	return (
		<>
			<Header hideSettings onBack={() => navigate('/worlds')}><span className="text-fg-2 text-lg tracking-[0.05em]">Create World</span></Header>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				<WorldForm value={value} onChange={setValue} isSaving={isSaving} onSubmit={save} />
			</div>
		</>
	);
}

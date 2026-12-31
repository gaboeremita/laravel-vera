import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.ts';
import { reportChange } from '../../utils/reportChange.ts';
import Header from '../../components/Header.tsx';
import WorldForm from '../../components/world/WorldForm.tsx';
import { toSentimentPayload } from '../../utils/sentiments.ts';
import type { WorldDraft } from '../../components/world/WorldForm.tsx';
import type { LayoutContext } from '../../layouts/AuthenticatedLayout.tsx';
import type { World } from '../../types/world.ts';

export default function CreateWorldPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const [value, setValue] = useState<WorldDraft>({ name: '', slug: '', description: '', assistantContextPrompt: '', npcContextPrompt: '', sentimentDefinitions: [] });
	const [isSaving, setIsSaving] = useState(false);

	const save = () => reportChange(addToast, { failure: 'Failed to create world', setIsBusy: setIsSaving }, async () => {
		const payload = { ...value, creatorPassword: value.creatorPassword || null, sentimentDefinitions: toSentimentPayload(value.sentimentDefinitions) };
		const world = await readJson<World>(await api.post(route('worlds.store'), payload));
		void navigate(`/worlds/${world.id}/edit`);
	});

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/worlds')}><span className="text-fg-2 text-lg tracking-[0.05em]">Create World</span></Header>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				<WorldForm value={value} onChange={setValue} isSaving={isSaving} onSubmit={() => void save()} />
			</div>
		</>
	);
}

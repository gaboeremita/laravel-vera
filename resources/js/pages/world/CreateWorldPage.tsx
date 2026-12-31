import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header.tsx';
import WorldForm from '../../components/world/WorldForm.tsx';
import { toSentimentPayload } from '../../utils/sentiments.ts';
import { useCreateWorldMutation } from '../../store/world/worlds.ts';
import type { WorldDraft } from '../../components/world/WorldForm.tsx';

export default function CreateWorldPage() {
	const navigate = useNavigate();
	const [value, setValue] = useState<WorldDraft>({ name: '', slug: '', description: '', assistantContextPrompt: '', npcContextPrompt: '', sentimentDefinitions: [] });
	const [createWorld, { isLoading: isSaving }] = useCreateWorldMutation();

	const save = async () => {
		const { data: world } = await createWorld({ ...value, creatorPassword: value.creatorPassword || null, sentimentDefinitions: toSentimentPayload(value.sentimentDefinitions) });
		if (world) void navigate(`/worlds/${world.id}/edit`);
	};

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/worlds')}><span className="text-fg-2 text-lg tracking-[0.05em]">Create World</span></Header>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				<WorldForm value={value} onChange={(changes) => setValue((current) => ({ ...current, ...changes }))} isSaving={isSaving} onSubmit={() => void save()} />
			</div>
		</>
	);
}

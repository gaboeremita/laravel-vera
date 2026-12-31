import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import AssistantFields from '../components/assistants/AssistantFields.tsx';
import AssistantModelFiles from '../components/assistants/AssistantModelFiles.tsx';
import EmotionSections from '../components/assistants/EmotionSections.tsx';
import PosturePoseSections from '../components/assistants/PosturePoseSections.tsx';
import { SaveButton } from '../components/common/FormButtons.tsx';
import FormSection from '../components/common/FormSection.tsx';
import CheckboxField from '../components/common/fields/CheckboxField.tsx';
import Header from '../components/Header.tsx';
import PromptTreeEditor from '../components/prompts/PromptTreeEditor.tsx';
import { useSavedEmotions } from '../hooks/useAssistantEmotions.ts';
import { useSavedPoses } from '../hooks/useAssistantPoses.ts';
import usePrompt from '../hooks/usePrompt.ts';
import { api, readJson } from '../utils/api.ts';
import { carriesClips } from '../utils/assistantBody.ts';
import { assistantPayload, toAssistantDetails, withChanges } from '../utils/assistantDetails.ts';
import { FIELD_LABEL } from '../utils/formFieldStyles.ts';
import { hasConnectionWithoutRoles, loadMcpConnections, syncMcpConnections } from '../utils/mcpConnections.ts';
import { modelVoiceSettings, toModelVoice } from '../utils/modelVoiceSettings.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import { failureReason, reportChange } from '../utils/reportChange.ts';
import { toSentimentRows } from '../utils/sentiments.ts';
import type { AddToast } from '../hooks/useToast.ts';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';
import type { Assistant, AssistantKind } from '../types/assistants.ts';
import type { DetailsChange } from '../utils/assistantDetails.ts';
import type { McpConnections } from '../utils/mcpConnections.ts';
import type { ModelVoice, ModelVoiceSettings } from '../utils/modelVoiceSettings.ts';

/** An assistant with what is saved apart from it. */
interface SavedAssistant {
	assistant: Assistant;
	modelVoice: ModelVoice;
	mcpConnections: McpConnections;
}

interface EditFormProps {
	assistant: Assistant;
	savedModelVoice: ModelVoice;
	savedMcpConnections: McpConnections;
	prompt: ReturnType<typeof usePrompt>;
	isNpc: boolean;
	onBack: () => void;
	addToast: AddToast;
}

/** The models and voice are part of the settings. An assistant chooses most of them on pages of their own. */
async function loadModelVoice(assistantId: number) {
	return toModelVoice(await readJson<ModelVoiceSettings>(await api.get(route('settings.show', { assistant: assistantId }))));
}

function EditForm({ assistant, savedModelVoice, savedMcpConnections, prompt, isNpc, onBack, addToast }: EditFormProps) {
	const [details, setDetails] = useState(() => toAssistantDetails(assistant, savedMcpConnections));
	const [connectedMcpServerIds, setConnectedMcpServerIds] = useState(() => Object.keys(savedMcpConnections).map(Number));
	const [modelVoice, setModelVoice] = useState(savedModelVoice);
	const [isSaving, setIsSaving] = useState(false);
	const emotions = useSavedEmotions(assistant, addToast);
	const poses = useSavedPoses(assistant, addToast);

	const hasAvatar = details.portraitType === 'avatar3d';
	const bringsItsPoses = carriesClips(assistant.body);
	const changeDetails = (changes: DetailsChange) => setDetails((current) => withChanges(current, changes));

	const saveModelVoice = (changes: Partial<ModelVoice>) => reportChange(addToast, { success: 'Saved', failure: 'Failed to save the choice' }, async () => {
		await readJson(await api.put(route('settings.update', { assistant: assistant.id }), modelVoiceSettings(changes)));
		setModelVoice((current) => ({ ...current, ...changes }));
	});

	const save = async () => {
		const payload = assistantPayload(details, isNpc);
		if (!payload.name || !payload.slug) {
			addToast('Name and slug are required', 'error');
			return;
		}
		if (hasConnectionWithoutRoles(details.mcpConnections, connectedMcpServerIds)) {
			addToast('Pick at least one role for each MCP server you connect', 'error');
			return;
		}

		await reportChange(addToast, { success: `${isNpc ? 'NPC' : 'Assistant'} saved`, failure: `Failed to save the ${isNpc ? 'NPC' : 'assistant'}`, setIsBusy: setIsSaving }, async () => {
			await readJson(await api.patch(route('assistants.update', { assistant: assistant.id }), payload));
			if (!isNpc) changeDetails({ sentiments: toSentimentRows(payload.sentimentDefinitions) });
			const { ids, failure } = await syncMcpConnections(assistant.id, connectedMcpServerIds, details.mcpConnections);
			setConnectedMcpServerIds(ids);
			changeDetails((current) => ({
				mcpConnections: Object.fromEntries(Object.entries(current.mcpConnections).map(([serverId, connection]) => [serverId, { ...connection, wanted: ids.includes(Number(serverId)) }])),
			}));
			if (failure) throw new Error(`Saved, but an MCP server connection failed: ${failureReason(failure, 'the server gave no reason')}`);
		});
	};

	return (
		<>
			<Header
				status={pageStatus({ isSaving })}
				actions={<SaveButton onClick={() => void save()} disabled={isSaving} className="px-6">{isSaving ? 'SAVING...' : 'SAVE'}</SaveButton>}
				align="center"
				onBack={onBack}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Edit — {details.name}</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-8">
				<AssistantFields
					details={details}
					onChange={changeDetails}
					isNpc={isNpc}
					isNew={false}
					modelVoice={modelVoice}
					onModelVoiceChange={saveModelVoice}
					promptSections={prompt.promptTree.sections}
					assistantId={assistant.id}
					connectedMcpServerIds={connectedMcpServerIds}
					addToast={addToast}
				>
					<div hidden={!hasAvatar} className="space-y-4">
						<CheckboxField label="Hovers" checked={details.hovers} onChange={(hovers) => changeDetails({ hovers })} />
						<CheckboxField label="Shimmers" checked={details.shimmers} onChange={(shimmers) => changeDetails({ shimmers })} />
						<AssistantModelFiles assistant={assistant} onModelUploaded={async () => { if (bringsItsPoses) await poses.reload(); }} addToast={addToast} />
					</div>
					{!hasAvatar && <EmotionSections library={emotions} />}
					{hasAvatar && bringsItsPoses && (
						<div className="space-y-2">
							<p className={FIELD_LABEL}>Poses</p>
							<p className="text-fg-3 text-xs">Its poses are the animation clips in its model file, one per clip, named after the clip. Upload a new model to change them.</p>
							<p className="text-accent text-sm">{poses.poses.map((pose) => pose.name).join(', ') || 'None'}</p>
						</div>
					)}
					{hasAvatar && !bringsItsPoses && <PosturePoseSections library={poses} />}
				</AssistantFields>

				<FormSection title="Prompt">
					{prompt.failedToLoad ? (
						<p className="text-danger text-sm">The prompt couldn't be loaded. Reload the page to try again.</p>
					) : (
						<PromptTreeEditor promptTree={prompt.promptTree} jsonRows={20} />
					)}
				</FormSection>
			</div>
		</>
	);
}

export default function EditAssistantPage({ kind = 'assistant' }: { kind?: AssistantKind }) {
	const assistantId = Number(useParams().assistantId);
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const isNpc = kind === 'world_npc';
	const collectionPath = isNpc ? '/npcs' : '/assistants';
	const [saved, setSaved] = useState<SavedAssistant | null>(null);
	const prompt = usePrompt(assistantId, addToast);

	const giveUp = useEffectEvent((error: unknown) => {
		addToast(failureReason(error, `Failed to load the ${isNpc ? 'NPC' : 'assistant'}`), 'error');
		void navigate(collectionPath, { replace: true });
	});

	useEffect(() => {
		let isCurrent = true;
		const load = async () => {
			try {
				const [assistant, modelVoice, mcpConnections] = await Promise.all([
					api.get(route('assistants.show', { assistant: assistantId })).then((response) => readJson<Assistant>(response)),
					loadModelVoice(assistantId),
					loadMcpConnections(assistantId),
				]);
				if (isCurrent) setSaved({ assistant, modelVoice, mcpConnections });
			} catch (error) {
				if (isCurrent) giveUp(error);
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [assistantId, isNpc]);

	const leave = () => void navigate(collectionPath);

	if (saved?.assistant.id !== assistantId || prompt.isLoading) {
		return (
			<>
				<Header status={pageStatus({ isLoading: true })} onBack={leave}>
					<span className="text-fg-2 text-sm tracking-[0.05em]">Edit {isNpc ? 'NPC' : 'Assistant'}</span>
				</Header>
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			</>
		);
	}

	return <EditForm key={assistantId} assistant={saved.assistant} savedModelVoice={saved.modelVoice} savedMcpConnections={saved.mcpConnections} prompt={prompt} isNpc={isNpc} onBack={leave} addToast={addToast} />;
}

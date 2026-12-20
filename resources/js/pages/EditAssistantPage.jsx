import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import AssistantFields from '../components/assistants/AssistantFields.jsx';
import AssistantModelFiles from '../components/assistants/AssistantModelFiles.jsx';
import EmotionSections from '../components/assistants/EmotionSections.jsx';
import PosturePoseSections from '../components/assistants/PosturePoseSections.jsx';
import { SaveButton } from '../components/common/FormButtons.jsx';
import CheckboxField from '../components/common/fields/CheckboxField.jsx';
import Header from '../components/Header.jsx';
import PromptTreeEditor from '../components/prompts/PromptTreeEditor.jsx';
import { useSavedEmotions } from '../hooks/useAssistantEmotions.js';
import { useSavedPoses } from '../hooks/useAssistantPoses.js';
import usePrompt from '../hooks/usePrompt.js';
import { api, readJson } from '../utils/api.js';
import { carriesClips } from '../utils/assistantBody.js';
import { assistantPayload, toAssistantDetails, withChanges } from '../utils/assistantDetails.js';
import { FIELD_LABEL } from '../utils/formFieldStyles.js';
import { hasConnectionWithoutRoles, loadMcpConnections, syncMcpConnections } from '../utils/mcpConnections.js';
import { modelVoiceSettings, toModelVoice } from '../utils/modelVoiceSettings.js';
import { pageStatus } from '../utils/pageStatus.js';
import { reportChange } from '../utils/reportChange.js';
import { toSentimentRows } from '../utils/sentiments.js';

/** An NPC's model and voice are part of its settings, which an assistant has a page for. */
async function loadModelVoice(assistantId) {
	return toModelVoice(await readJson(await api.get(route('settings.show', { assistant: assistantId }))));
}

function EditForm({ assistant, savedModelVoice, savedMcpConnections, prompt, isNpc, onBack, addToast }) {
	const [details, setDetails] = useState(() => toAssistantDetails(assistant, savedMcpConnections));
	const [connectedMcpServerIds, setConnectedMcpServerIds] = useState(() => Object.keys(savedMcpConnections).map(Number));
	const [modelVoice, setModelVoice] = useState(savedModelVoice);
	const [isSaving, setIsSaving] = useState(false);
	const emotions = useSavedEmotions(assistant, addToast);
	const poses = useSavedPoses(assistant, addToast);

	const hasAvatar = details.portraitType === 'avatar3d';
	const bringsItsPoses = carriesClips(assistant.body);
	const changeDetails = (changes) => setDetails((current) => withChanges(current, changes));

	const saveModelVoice = (changes) => reportChange(addToast, { success: 'Saved', failure: 'Failed to save the model and voice' }, async () => {
		await readJson(await api.put(route('settings.update', { assistant: assistant.id }), modelVoiceSettings(changes)));
		setModelVoice((current) => ({ ...current, ...changes }));
	});

	const save = async () => {
		const payload = assistantPayload(details, isNpc);
		if (!payload.name || !payload.slug) {
			addToast('Name and slug are required', 'error');
			return;
		}
		if (!isNpc && hasConnectionWithoutRoles(details.mcpConnections, connectedMcpServerIds)) {
			addToast('Pick at least one role for each MCP server you connect', 'error');
			return;
		}

		await reportChange(addToast, { success: `${isNpc ? 'NPC' : 'Assistant'} saved`, failure: `Failed to save the ${isNpc ? 'NPC' : 'assistant'}`, setIsBusy: setIsSaving }, async () => {
			await readJson(await api.patch(route('assistants.update', { assistant: assistant.id }), payload));
			if (isNpc) return;
			changeDetails({ sentiments: toSentimentRows(payload.sentimentDefinitions) });
			const { ids, failure } = await syncMcpConnections(assistant.id, connectedMcpServerIds, details.mcpConnections);
			setConnectedMcpServerIds(ids);
			changeDetails((current) => ({
				mcpConnections: Object.fromEntries(Object.entries(current.mcpConnections).map(([serverId, connection]) => [serverId, { ...connection, wanted: ids.includes(Number(serverId)) }])),
			}));
			if (failure) throw new Error(`Saved, but an MCP server connection failed: ${failure.message}`);
		});
	};

	return (
		<>
			<Header
				status={pageStatus({ isSaving })}
				onBack={onBack}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Edit — {details.name}</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-6">
				<div className="space-y-4">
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
					/>

					<div hidden={!hasAvatar} className="space-y-4">
						<CheckboxField label="Hovers" checked={details.hovers} onChange={(hovers) => changeDetails({ hovers })} />
						<CheckboxField label="Shimmers" checked={details.shimmers} onChange={(shimmers) => changeDetails({ shimmers })} />
						<AssistantModelFiles assistant={assistant} onModelUploaded={async () => { if (bringsItsPoses) await poses.reload(); }} addToast={addToast} />
					</div>

					<div className="flex justify-end">
						<SaveButton onClick={save} disabled={isSaving} className="px-6">{isSaving ? 'SAVING...' : 'SAVE'}</SaveButton>
					</div>
				</div>

				<div className="border-t border-line-1" />
				{!hasAvatar && <EmotionSections library={emotions} />}
				{hasAvatar && bringsItsPoses && (
					<div className="space-y-2">
						<p className={FIELD_LABEL}>Poses</p>
						<p className="text-fg-3 text-xs">Its poses are the animation clips in its model file, one per clip, named after the clip. Upload a new model to change them.</p>
						<p className="text-accent text-sm">{poses.poses.map((pose) => pose.name).join(', ') || 'None'}</p>
					</div>
				)}
				{hasAvatar && !bringsItsPoses && <PosturePoseSections library={poses} />}

				<div className="border-t border-line-1" />
				{prompt.failedToLoad ? (
					<p className="text-danger text-sm">The prompt couldn't be loaded. Reload the page to try again.</p>
				) : (
					<PromptTreeEditor promptTree={prompt.promptTree} jsonRows={20} heading={<p className={FIELD_LABEL}>Prompt</p>} />
				)}
			</div>
		</>
	);
}

export default function EditAssistantPage({ kind = 'assistant' }) {
	const assistantId = Number(useParams().assistantId);
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const isNpc = kind === 'world_npc';
	const collectionPath = isNpc ? '/npcs' : '/assistants';
	const [saved, setSaved] = useState(null);
	const prompt = usePrompt(assistantId, addToast);

	const giveUp = useEffectEvent((error) => {
		addToast(error.message || `Failed to load the ${isNpc ? 'NPC' : 'assistant'}`, 'error');
		navigate(collectionPath, { replace: true });
	});

	useEffect(() => {
		let isCurrent = true;
		const load = async () => {
			try {
				const [assistant, modelVoice, mcpConnections] = await Promise.all([
					api.get(route('assistants.show', { assistant: assistantId })).then(readJson),
					isNpc ? loadModelVoice(assistantId) : null,
					isNpc ? {} : loadMcpConnections(assistantId),
				]);
				if (isCurrent) setSaved({ assistant, modelVoice, mcpConnections });
			} catch (error) {
				if (isCurrent) giveUp(error);
			}
		};
		void load();
		return () => { isCurrent = false; };
	}, [assistantId, isNpc]);

	const leave = () => navigate(collectionPath);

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

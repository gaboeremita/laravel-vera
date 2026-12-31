import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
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
import useAssistantPrompt from '../hooks/useAssistantPrompt.ts';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import { carriesClips } from '../utils/assistantBody.ts';
import { assistantPayload, toAssistantDetails, withChanges } from '../utils/assistantDetails.ts';
import { FIELD_LABEL } from '../utils/formFieldStyles.ts';
import { hasConnectionWithoutRoles, toMcpConnections } from '../utils/mcpConnections.ts';
import { modelVoiceSettings, toModelVoice } from '../utils/modelVoiceSettings.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import { failureReason } from '../utils/failureReason.ts';
import { toSentimentRows } from '../utils/sentiments.ts';
import { useAssistantQuery, useUpdateAssistantMutation } from '../store/assistants.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { useConnectedMcpServerIdsQuery, useSyncMcpConnectionsMutation } from '../store/mcpConnections.ts';
import { usePromptQuery } from '../store/prompts.ts';
import { useSettingsQuery, useUpdateSettingsMutation } from '../store/settings.ts';
import { toastShown } from '../store/toasts.ts';
import type { Assistant, AssistantKind } from '../types/assistants.ts';
import type { Settings } from '../store/settings.ts';
import type { AssistantPayload, DetailsChange } from '../utils/assistantDetails.ts';
import type { ModelVoice } from '../utils/modelVoiceSettings.ts';
import type { PromptSections } from '../utils/promptTree.ts';

interface EditFormProps {
	assistant: Assistant;
	settings: Settings;
	connectedMcpServerIds: number[];
	prompt: PromptSections | null;
	hasPromptFailed: boolean;
	isNpc: boolean;
	onBack: () => void;
}

function EditForm({ assistant, settings, connectedMcpServerIds, prompt, hasPromptFailed, isNpc, onBack }: EditFormProps) {
	const dispatch = useAppDispatch();
	const [details, setDetails] = useState(() => toAssistantDetails(assistant, toMcpConnections(connectedMcpServerIds)));
	const [isSaving, setIsSaving] = useState(false);
	const [updateAssistant] = useUpdateAssistantMutation();
	const [updateSettings] = useUpdateSettingsMutation();
	const [syncMcpConnections] = useSyncMcpConnectionsMutation();
	const promptTree = useAssistantPrompt(assistant.id, prompt);
	const emotions = useSavedEmotions(assistant);
	const poses = useSavedPoses(assistant);

	const hasAvatar = details.portraitType === 'avatar3d';
	const bringsItsPoses = carriesClips(assistant.body);
	const changeDetails = (changes: DetailsChange) => setDetails((current) => withChanges(current, changes));

	/** The models and voice are part of the settings. An assistant chooses most of them on pages of their own. */
	const saveModelVoice = (changes: Partial<ModelVoice>) => updateSettings({
		assistantId: assistant.id,
		changes: modelVoiceSettings(changes),
		messages: { success: 'Saved', failure: 'Failed to save the choice' },
	});

	/** Saves the details and then the MCP server connections. Returns what went wrong, or null. */
	const send = async (payload: AssistantPayload) => {
		const { error } = await updateAssistant({ assistantId: assistant.id, payload });
		if (error) return failureReason(error, `Failed to save the ${isNpc ? 'NPC' : 'assistant'}`);
		if (!isNpc) changeDetails({ sentiments: toSentimentRows(payload.sentimentDefinitions) });

		const { data: synced } = await syncMcpConnections({ assistantId: assistant.id, connectedIds: connectedMcpServerIds, connections: details.mcpConnections });
		if (!synced) return null;
		changeDetails((current) => ({
			mcpConnections: Object.fromEntries(Object.entries(current.mcpConnections).map(([serverId, connection]) => [serverId, { ...connection, wanted: synced.ids.includes(Number(serverId)) }])),
		}));
		return synced.failure === null ? null : `Saved, but an MCP server connection failed: ${synced.failure || 'the server gave no reason'}`;
	};

	const save = async () => {
		const payload = assistantPayload(details, isNpc);
		if (!payload.name || !payload.slug) {
			dispatch(toastShown('Name and slug are required', 'error'));
			return;
		}
		if (hasConnectionWithoutRoles(details.mcpConnections, connectedMcpServerIds)) {
			dispatch(toastShown('Pick at least one role for each MCP server you connect', 'error'));
			return;
		}

		setIsSaving(true);
		const failure = await send(payload);
		setIsSaving(false);
		dispatch(failure === null ? toastShown(`${isNpc ? 'NPC' : 'Assistant'} saved`, 'success') : toastShown(failure, 'error'));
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
					modelVoice={toModelVoice(settings)}
					onModelVoiceChange={saveModelVoice}
					promptSections={promptTree.sections}
					assistantId={assistant.id}
					connectedMcpServerIds={connectedMcpServerIds}
				>
					<div hidden={!hasAvatar} className="space-y-4">
						<CheckboxField label="Hovers" checked={details.hovers} onChange={(hovers) => changeDetails({ hovers })} />
						<CheckboxField label="Shimmers" checked={details.shimmers} onChange={(shimmers) => changeDetails({ shimmers })} />
						<AssistantModelFiles assistant={assistant} />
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
					{hasPromptFailed ? (
						<p className="text-danger text-sm">The prompt couldn't be loaded. Reload the page to try again.</p>
					) : (
						<PromptTreeEditor promptTree={promptTree} jsonRows={20} />
					)}
				</FormSection>
			</div>
		</>
	);
}

/** Loads an assistant with what is saved apart from it. When that fails, the user goes back to the list. */
function EditLoader({ assistantId, isNpc }: { assistantId: number; isNpc: boolean }) {
	const navigate = useNavigate();
	const { data: assistant, ...assistantQuery } = useAssistantQuery(assistantId);
	const { data: settings, ...settingsQuery } = useSettingsQuery(assistantId);
	const { data: connectedMcpServerIds, ...connectionsQuery } = useConnectedMcpServerIdsQuery(assistantId);
	const { data: prompt, ...promptQuery } = usePromptQuery(assistantId);
	const { isLoading, hasFailed } = useFreshAnswer(assistantQuery, settingsQuery, connectionsQuery);
	const { isLoading: isPromptLoading, hasFailed: hasPromptFailed } = useFreshAnswer(promptQuery);
	const collectionPath = isNpc ? '/npcs' : '/assistants';
	const leave = () => void navigate(collectionPath);

	if (hasFailed) return <Navigate to={collectionPath} replace />;

	if (isLoading || isPromptLoading || !assistant || !settings || !connectedMcpServerIds) {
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

	return <EditForm assistant={assistant} settings={settings} connectedMcpServerIds={connectedMcpServerIds} prompt={prompt ?? null} hasPromptFailed={hasPromptFailed} isNpc={isNpc} onBack={leave} />;
}

export default function EditAssistantPage({ kind = 'assistant' }: { kind?: AssistantKind }) {
	const assistantId = Number(useParams().assistantId);

	return <EditLoader key={assistantId} assistantId={assistantId} isNpc={kind === 'world_npc'} />;
}

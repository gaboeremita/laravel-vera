import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import AssistantFields from '../components/assistants/AssistantFields.tsx';
import BrandingFields from '../components/assistants/BrandingFields.tsx';
import EmotionSections from '../components/assistants/EmotionSections.tsx';
import PosturePoseSections from '../components/assistants/PosturePoseSections.tsx';
import { SaveButton } from '../components/common/FormButtons.tsx';
import FormSection from '../components/common/FormSection.tsx';
import Header from '../components/Header.tsx';
import PromptTreeEditor from '../components/prompts/PromptTreeEditor.tsx';
import { useStagedEmotions } from '../hooks/useAssistantEmotions.ts';
import { useStagedPoses } from '../hooks/useAssistantPoses.ts';
import usePromptTree from '../hooks/usePromptTree.ts';
import { api, ensureOk, readJson, toFormData } from '../utils/api.ts';
import { carriesClips, modelExtension } from '../utils/assistantBody.ts';
import { assistantPayload, newAssistantDetails, withChanges } from '../utils/assistantDetails.ts';
import { hasBrandingChanges, saveBranding, toBrandingForm } from '../utils/branding.ts';
import { FIELD_LABEL } from '../utils/formFieldStyles.ts';
import { hasConnectionWithoutRoles, syncMcpConnections } from '../utils/mcpConnections.ts';
import { modelVoiceSettings } from '../utils/modelVoiceSettings.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import { failureReason } from '../utils/reportChange.ts';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';
import type { AssistantKind } from '../types/assistants.ts';
import type { DetailsChange } from '../utils/assistantDetails.ts';
import type { ModelVoice } from '../utils/modelVoiceSettings.ts';

const DEFAULT_MODEL_VOICE: ModelVoice = { aiModelId: null, subagentsModelId: null, reviewerModelId: null, imageGenModelId: null, ttsModelId: null, ttsVoice: null };

/** The reason an error gives, to add after what failed. Empty when it gives none. */
function reasonInBrackets(error: unknown) {
	const reason = failureReason(error, '');
	return reason && ` (${reason})`;
}

export default function CreateAssistantPage({ kind = 'assistant' }: { kind?: AssistantKind }) {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const isNpc = kind === 'world_npc';
	const kindName = isNpc ? 'NPC' : 'Assistant';
	const collectionPath = isNpc ? '/npcs' : '/assistants';

	const [details, setDetails] = useState(() => newAssistantDetails(isNpc));
	const [modelVoice, setModelVoice] = useState(DEFAULT_MODEL_VOICE);
	const [branding, setBranding] = useState(toBrandingForm);
	const [modelFile, setModelFile] = useState<File | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const emotions = useStagedEmotions();
	const poses = useStagedPoses(addToast);
	const promptTree = usePromptTree(null);

	const hasAvatar = details.portraitType === 'avatar3d';
	const extension = modelExtension(details.body);
	const bringsItsPoses = carriesClips(details.body);

	const changeDetails = (changes: DetailsChange) => {
		setDetails((current) => withChanges(current, changes));
		if (typeof changes !== 'function' && changes.body) setModelFile(null);
	};

	const isConnectingMcpServers = details.mode === 'agent' && Object.values(details.mcpConnections).some((connection) => connection.wanted);

	const missing = () => {
		if (isNpc && !details.name.trim()) return 'Name is required';
		if (!isNpc && (!details.name.trim() || !details.slug.trim())) return 'Name and slug are required';
		if (isNpc && !modelFile) return 'NPCs require a 3D avatar file';
		if (!hasAvatar && !emotions.hasDefault) return 'A default image is required';
		if (isConnectingMcpServers && hasConnectionWithoutRoles(details.mcpConnections)) return 'Pick at least one role for each MCP server you connect';
		return promptTree.jsonError ? `Prompt: ${promptTree.jsonError}` : null;
	};

	const newAssistantForm = () => {
		const { name, slug, description, opening_message, archive_id, mode, portrait_type, agent_config, sentimentDefinitions, tools } = assistantPayload(details, isNpc);
		const form = toFormData({
			name, description, opening_message, archive_id, mode, portrait_type,
			prompt: promptTree.sections && JSON.stringify(promptTree.sections),
			tools: tools && JSON.stringify(tools),
			...(isNpc
				? { body: details.body, vrm: modelFile }
				: { slug, agent_config: JSON.stringify(agent_config), sentimentDefinitions: JSON.stringify(sentimentDefinitions) }),
		});
		if (!hasAvatar) emotions.appendTo(form);
		else if (!bringsItsPoses) poses.appendTo(form);
		return form;
	};

	/** What a new one gets with requests of its own, once it exists. */
	const finishCreating = async (assistant: number) => {
		const { subagentsModelId, reviewerModelId } = modelVoice;
		if (isNpc || subagentsModelId || reviewerModelId) await ensureOk(await api.put(route('settings.update', { assistant }), modelVoiceSettings(isNpc ? modelVoice : { subagentsModelId, reviewerModelId })));
		if (!isNpc && hasAvatar && modelFile) await ensureOk(await api.postForm(route('assistants.vrm.store', { assistant }), toFormData({ vrm: modelFile })));
	};

	const create = async () => {
		const problem = missing();
		if (problem) {
			addToast(problem, 'error');
			return;
		}

		setIsSaving(true);
		let created: { id: number };
		try {
			created = await readJson<{ id: number }>(await api.postForm(route(isNpc ? 'npcs.store' : 'assistants.store'), newAssistantForm()));
		} catch (error) {
			addToast(failureReason(error, `Failed to create the ${isNpc ? 'NPC' : 'assistant'}`), 'error');
			setIsSaving(false);
			return;
		}

		try {
			await finishCreating(created.id);
			addToast(`${kindName} created`, 'success');
		} catch (error) {
			const unsaved = isNpc ? 'its model and voice could not be saved' : 'its subagent model, reviewer model or 3D model file could not be saved';
			addToast(`${kindName} created, but ${unsaved}${reasonInBrackets(error)}. Set them on the edit screen.`, 'error');
		}
		if (hasBrandingChanges(branding)) {
			try {
				await saveBranding(created.id, branding);
			} catch (error) {
				addToast(`${kindName} created, but its branding could not be saved${reasonInBrackets(error)}. Set it on its Settings page.`, 'error');
			}
		}
		if (isConnectingMcpServers) {
			const { failure } = await syncMcpConnections(created.id, [], details.mcpConnections);
			if (failure) addToast(`${kindName} created, but an MCP server connection failed${reasonInBrackets(failure)}. Set it on the edit screen.`, 'error');
		}
		void navigate(collectionPath);
	};

	return (
		<>
			<Header
				status={pageStatus({ isSaving })}
				onBack={() => void navigate(collectionPath)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">New {kindName}</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-8">
				<AssistantFields
					details={details}
					onChange={changeDetails}
					isNpc={isNpc}
					isNew
					modelVoice={modelVoice}
					onModelVoiceChange={(changes) => setModelVoice((current) => ({ ...current, ...changes }))}
					promptSections={promptTree.sections}
					addToast={addToast}
				>
					{hasAvatar && (
						<label className="block space-y-1">
							<span className={FIELD_LABEL}>
								{extension.toUpperCase()} File {isNpc ? <span className="text-danger">*</span> : <span className="text-fg-3 normal-case">(optional, can upload later)</span>}
							</span>
							<input
								type="file"
								key={details.body}
								accept={`.${extension}`}
								onChange={(event) => setModelFile(event.target.files?.[0] ?? null)}
								className="w-full text-sm text-accent file:mr-3 file:border file:border-line-1 file:bg-bg-1 file:text-fg-3 file:text-[0.65rem] file:tracking-[0.1em] file:px-3 file:py-1 file:cursor-pointer"
							/>
						</label>
					)}
					{!hasAvatar && <EmotionSections library={emotions} />}
					{hasAvatar && bringsItsPoses && <p className="text-fg-3 text-xs">Its poses are the animation clips in its model file, one per clip, named after the clip.</p>}
					{hasAvatar && !bringsItsPoses && <PosturePoseSections library={poses} />}
				</AssistantFields>

				{!isNpc && <BrandingFields branding={branding} onChange={setBranding} />}

				<FormSection title="Prompt">
					<PromptTreeEditor promptTree={promptTree} jsonRows={12} />
				</FormSection>

				<div className="flex justify-end pt-2 pb-4">
					<SaveButton onClick={() => void create()} disabled={isSaving} className="px-6">{isSaving ? 'CREATING...' : `CREATE ${isNpc ? 'NPC' : 'ASSISTANT'}`}</SaveButton>
				</div>
			</div>
		</>
	);
}

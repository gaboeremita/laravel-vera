import type { ReactNode } from 'react';
import { route } from 'ziggy-js';
import { useAiProviders } from '../../hooks/useProviders.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import type { ArchiveSummary } from '../../types/archives.ts';
import { api, readJson } from '../../utils/api.ts';
import type { AssistantDetails, DetailsChange } from '../../utils/assistantDetails.ts';
import type { ModelVoice } from '../../utils/modelVoiceSettings.ts';
import type { PromptSections } from '../../utils/promptTree.ts';
import ModelSelect from '../ai/ModelSelect.tsx';
import ModelVoiceFields from '../ai/ModelVoiceFields.tsx';
import FormSection from '../common/FormSection.tsx';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import SelectField from '../common/fields/SelectField.tsx';
import TextAreaField from '../common/fields/TextAreaField.tsx';
import TextField from '../common/fields/TextField.tsx';
import ToolsSection from '../tools/ToolsSection.tsx';
import SentimentsEditor from './SentimentsEditor.tsx';
import TermRuleSettings from './TermRuleSettings.tsx';

interface AssistantFieldsProps {
	details: AssistantDetails;
	onChange: (change: DetailsChange) => void;
	isNpc: boolean;
	isNew: boolean;
	modelVoice: ModelVoice;
	onModelVoiceChange: (changes: Partial<ModelVoice>) => unknown;
	promptSections: PromptSections | null;
	assistantId?: number | string | null;
	connectedMcpServerIds?: number[];
	addToast: AddToast;
	children: ReactNode;
}

const NOT_CONNECTED: number[] = [];

const loadArchives = async () => readJson<ArchiveSummary[]>(await api.get(route('archives.index')));

/**
 * What an assistant or NPC is: their name, texts, archive, models, tools and
 * how they are shown. `onChange` gets the details that changed. A new NPC gets its
 * slug, opening message, mode and kind of portrait without being asked, and
 * chooses its body, which can't change later. `promptSections` are offered to
 * the term rules. `onChange` also takes a function of the current details.
 * A saved assistant comes with its `assistantId` and, in `connectedMcpServerIds`,
 * the MCP servers it is connected to now. `children` go in the Appearance section.
 */
export default function AssistantFields({ details, onChange, isNpc, isNew, modelVoice, onModelVoiceChange, promptSections, assistantId = null, connectedMcpServerIds = NOT_CONNECTED, addToast, children }: AssistantFieldsProps) {
	const { data: archives } = useServerData(loadArchives, { initial: [], failure: 'Failed to load the archives', addToast });
	const isNewNpc = isNpc && isNew;
	const hasAgentTool = (name: string) => details.mode === 'agent' && details.tools?.includes(name) === true;
	const showSubagentModel = hasAgentTool('start_subagents');
	const showReviewerModel = hasAgentTool('request_review');
	const aiProviders = useAiProviders(addToast, isNpc || showSubagentModel || showReviewerModel);
	const set = <Field extends keyof AssistantDetails>(field: Field) => (value: AssistantDetails[Field]) => onChange({ [field]: value });

	return (
		<>
			<FormSection title="Profile">
				<TextField label="Name" value={details.name} onChange={set('name')} placeholder="e.g. VERA" />
				{!isNewNpc && <TextField label="Slug" value={details.slug} onChange={set('slug')} placeholder="e.g. vera" />}
				<TextAreaField label="Description" value={details.description} onChange={set('description')} placeholder="A short description of this assistant" />
				{!isNewNpc && <TextAreaField label="Opening Message" value={details.openingMessage} onChange={set('openingMessage')} placeholder="First message when a new conversation starts" />}
			</FormSection>

			<FormSection title="Knowledge">
				<SelectField label="Archive" value={details.archiveId} onChange={set('archiveId')}>
					<option value="">— None —</option>
					{archives.map((archive) => <option key={archive.id} value={archive.id}>{archive.name}</option>)}
				</SelectField>
				{!isNpc && (
					<>
						<CheckboxField label="Show sources" checked={details.showsSources} onChange={set('showsSources')} />
						<TermRuleSettings sections={promptSections} value={details.termRules} onChange={set('termRules')} />
					</>
				)}
			</FormSection>

			<FormSection title="Tools">
				{!isNewNpc && (
					<SelectField label="Mode" value={details.mode} onChange={set('mode')}>
						<option value="assistant">Assistant</option>
						<option value="agent">Agent</option>
					</SelectField>
				)}
				<ToolsSection details={details} onChange={onChange} isNpc={isNpc} assistantId={assistantId} connectedMcpServerIds={connectedMcpServerIds} addToast={addToast} />
			</FormSection>

			{(isNpc || showSubagentModel || showReviewerModel) && (
				<FormSection title="Models">
					{isNpc && <ModelVoiceFields value={modelVoice} onChange={onModelVoiceChange} aiProviders={aiProviders} addToast={addToast} />}
					{showSubagentModel && (
						<ModelSelect
							label="Subagent model"
							emptyLabel="Same as assistant"
							providers={aiProviders}
							requiresTools
							value={modelVoice.subagentsModelId}
							onChange={(subagentsModelId) => onModelVoiceChange({ subagentsModelId })}
						/>
					)}
					{showReviewerModel && (
						<ModelSelect
							label="Reviewer model"
							emptyLabel="Same as assistant"
							providers={aiProviders}
							requiresTools
							value={modelVoice.reviewerModelId}
							onChange={(reviewerModelId) => onModelVoiceChange({ reviewerModelId })}
						/>
					)}
				</FormSection>
			)}

			{!isNpc && (
				<FormSection title="Sentiments">
					<SentimentsEditor value={details.sentiments} onChange={set('sentiments')} hint="How the assistant feels about you outside any world, each from -10 to 10 per conversation, starting at 0." />
				</FormSection>
			)}

			<FormSection title="Appearance">
				{isNewNpc ? (
					<SelectField label="Body" value={details.body} onChange={set('body')}>
						<option value="humanoid">Person</option>
						<option value="quadruped">Four-legged animal</option>
					</SelectField>
				) : (
					<SelectField label="Portrait Type" value={details.portraitType} onChange={set('portraitType')}>
						<option value="image">Image</option>
						<option value="avatar3d">3D Avatar</option>
					</SelectField>
				)}
				{children}
			</FormSection>
		</>
	);
}

import { route } from 'ziggy-js';
import { useAiProviders } from '../../hooks/useProviders.js';
import useServerData from '../../hooks/useServerData.js';
import { api, readJson } from '../../utils/api.js';
import ModelSelect from '../ai/ModelSelect.jsx';
import ModelVoiceFields from '../ai/ModelVoiceFields.jsx';
import FormSection from '../common/FormSection.jsx';
import CheckboxField from '../common/fields/CheckboxField.jsx';
import SelectField from '../common/fields/SelectField.jsx';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import TextField from '../common/fields/TextField.jsx';
import ToolsSection from '../tools/ToolsSection.jsx';
import SentimentsEditor from './SentimentsEditor.jsx';
import TermRuleSettings from './TermRuleSettings.jsx';

const NOT_CONNECTED = [];

const loadArchives = async () => readJson(await api.get(route('archives.index')));

/**
 * What an assistant or NPC is: their name, texts, archive, models, tools and
 * how they are shown. `onChange` gets the details that changed. A new NPC gets its
 * slug, opening message, mode and kind of portrait without being asked, and
 * chooses its body, which can't change later. `promptSections` are offered to
 * the term rules. `onChange` also takes a function of the current details.
 * A saved assistant comes with its `assistantId` and, in `connectedMcpServerIds`,
 * the MCP servers it is connected to now. `children` go in the Appearance section.
 */
export default function AssistantFields({ details, onChange, isNpc, isNew, modelVoice, onModelVoiceChange, promptSections, assistantId = null, connectedMcpServerIds = NOT_CONNECTED, addToast, children }) {
	const { data: archives } = useServerData(loadArchives, { initial: [], failure: 'Failed to load the archives', addToast });
	const isNewNpc = isNpc && isNew;
	const hasAgentTool = (name) => details.mode === 'agent' && details.tools?.includes(name) === true;
	const showSubagentModel = hasAgentTool('start_subagents');
	const showReviewerModel = hasAgentTool('request_review');
	const aiProviders = useAiProviders(addToast, isNpc || showSubagentModel || showReviewerModel);
	const set = (field) => (value) => onChange({ [field]: value });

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

import { useState } from 'react';
import { route } from 'ziggy-js';
import { api, errorFields, readJson } from '../../../utils/api.ts';
import type { FieldErrors as FieldMessages } from '../../../utils/api.ts';
import { failureReason } from '../../../utils/reportChange.ts';
import { FormActions } from '../../common/FormButtons.tsx';
import ConditionBuilder from './ConditionBuilder.tsx';
import { EVERYWHERE_CONDITION_TYPES, OFFER_WHEN_CONDITION_TYPES } from '../../../utils/world/questConditionTypes.ts';
import QuestBeatEditor from './QuestBeatEditor.tsx';
import RubricEditor, { FieldErrors } from './RubricEditor.tsx';
import Toggle from '../../common/fields/Toggle.tsx';
import { FIELD_INPUT, FIELD_LABEL } from '../../../utils/formFieldStyles.ts';
import { isFields } from '../navigation/zoneAccess.ts';
import { useAppDispatch } from '../../../store/hooks.ts';
import { toastShown } from '../../../store/toasts.ts';
import type { QuestOptions } from '../../../hooks/world/useQuestOptions.ts';
import type { Campaign, Quest, QuestBeat, QuestDefinition, QuestRequirement, QuestStart, RewardDefinition } from '../../../types/quests.ts';
import type { Condition } from '../../../types/world.ts';
import type { ConditionContext } from './ConditionBuilder.tsx';
import type { ErrorsAt } from './RubricEditor.tsx';

interface QuestDraft {
	key: string;
	title: string;
	campaignId: number | null;
	definition: QuestDefinition;
}

interface RequirementsProps {
	requires: QuestRequirement[];
	onChange: (requires: QuestRequirement[]) => void;
	options: QuestOptions;
	errorsAt: ErrorsAt;
}

interface QuestRewardEditorProps {
	value: RewardDefinition | null;
	onChange: (reward: RewardDefinition | null) => void;
	options: QuestOptions;
	errorsAt: ErrorsAt;
}

interface OptionalConditionProps {
	label: string;
	emptyLabel: string;
	value: Condition | null;
	onChange: (value: Condition | null) => void;
	options: QuestOptions;
	context: ConditionContext;
	path: string;
	errorsAt: ErrorsAt;
}

type OfferStart = Extract<QuestStart, { mode: 'offer' }>;

interface OfferConditionsProps {
	start: OfferStart;
	onChange: (start: OfferStart) => void;
	options: QuestOptions;
	context: ConditionContext;
	errorsAt: ErrorsAt;
}

interface QuestEditorProps {
	worldId: number;
	/** Null for a quest that isn't saved yet. */
	quest: Quest | null;
	options: QuestOptions;
	campaigns?: Campaign[];
	onSaved: (quest: Quest) => Promise<unknown>;
	onCancel?: () => void;
}

const EDITING_MODES = ['form', 'json'] as const;

type EditingMode = (typeof EDITING_MODES)[number];

const HINT = 'normal-case text-fg-3';
const SMALL_BUTTON = 'text-[0.65rem] tracking-[0.1em] px-2 py-1 border border-dashed border-line-1 text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer';
const SECTION = 'text-fg-3 text-[0.65rem] tracking-[0.15em] flex items-center gap-3 pt-2';
const OUTCOMES = [['completed', 'Completed'], ['failed', 'Failed'], ['abandoned', 'Abandoned'], ['ended', 'Ended in any way']] as const;
const START_MODES = [['auto', 'With the session'], ['condition', 'On a condition'], ['offer', 'Offered by']] as const;

/** Errors at these definition paths are shown on their field; the rest are listed at the top. */
const FIELD_PATH = /^(description|start|requires\.\d|repeatable|beats\.\d|complete|fail|rubric\.|reward)/;

function newBeat(id = ''): QuestBeat {
	return { id, text: '', hidden: false, requires: [], when: null, knowledge: [], grants: [], questions: [] };
}

const NEW_DEFINITION: QuestDefinition = {
	description: '',
	start: { mode: 'auto' },
	requires: [],
	repeatable: false,
	beats: [newBeat('first')],
	complete: null,
	fail: null,
	rubric: { guidance: '', dimensions: [{ name: '', description: '' }], tiers: [] },
};

function newStart(mode: QuestStart['mode'], options: QuestOptions): QuestStart {
	if (mode === 'offer') return { mode, giver: options.residents[0]?.id ?? null };
	return mode === 'condition' ? { mode, when: null } : { mode };
}

function toDraft(quest: Quest | null): QuestDraft {
	return quest
		? { key: quest.key, title: quest.title, campaignId: quest.campaignId ?? null, definition: { ...NEW_DEFINITION, ...quest.definition } }
		: { key: '', title: '', campaignId: null, definition: NEW_DEFINITION };
}

/** The first problem that keeps JSON from being edited in the form, or null. */
function shapeProblem(parsed: unknown) {
	if (!isFields(parsed)) return 'The definition must be a JSON object.';
	if (!Array.isArray(parsed.beats)) return '"beats" must be a list.';
	if (parsed.beats.some((beat) => !isFields(beat))) return 'Each beat must be an object.';
	if (parsed.start !== undefined && (parsed.start === null || typeof parsed.start !== 'object')) return '"start" must be an object.';
	if (parsed.rubric !== undefined && (parsed.rubric === null || typeof parsed.rubric !== 'object')) return '"rubric" must be an object.';
	return null;
}

function Requirements({ requires, onChange, options, errorsAt }: RequirementsProps) {
	const [firstQuest] = options.quests;
	const update = (index: number, value: QuestRequirement) => onChange(requires.map((entry, position) => (position === index ? value : entry)));

	return (
		<div className="space-y-2">
			{requires.map((requirement, index) => {
				const kind = requirement.campaign !== undefined ? 'campaign' : 'quest';
				const source = kind === 'quest' ? options.quests.find((quest) => quest.key === requirement.quest) : options.campaigns.find((campaign) => campaign.key === requirement.campaign);
				return (
					<div key={index} className="flex flex-wrap items-center gap-2 hud-enter-fade">
						<select value={`${kind}:${requirement[kind] ?? ''}`} onChange={(event) => { const [nextKind, key] = event.target.value.split(':'); update(index, nextKind === 'campaign' ? { campaign: key, outcome: 'completed' } : { quest: key, outcome: 'completed' }); }} className={`${FIELD_INPUT} w-auto`} aria-label="Required quest or campaign">
							<optgroup label="Quests">{options.quests.map((quest) => <option key={quest.key} value={`quest:${quest.key}`}>{quest.title}</option>)}</optgroup>
							{options.campaigns.length > 0 && <optgroup label="Campaigns">{options.campaigns.map((campaign) => <option key={campaign.key} value={`campaign:${campaign.key}`}>{campaign.title}</option>)}</optgroup>}
						</select>
						<select value={requirement.outcome} onChange={(event) => update(index, { ...requirement, outcome: event.target.value })} className={`${FIELD_INPUT} w-auto`} aria-label="Outcome">
							{OUTCOMES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
							{(source?.tiers ?? []).map((tier) => <option key={tier} value={`tier:${tier}`}>Tier: {tier}</option>)}
						</select>
						<button type="button" onClick={() => onChange(requires.filter((_, position) => position !== index))} className="text-fg-3 hover:text-danger text-xs px-1 cursor-pointer transition-colors" aria-label="Remove requirement">✕</button>
						<FieldErrors messages={errorsAt(`requires.${index}`, true)} />
					</div>
				);
			})}
			{firstQuest && (
				<button type="button" onClick={() => onChange([...requires, { quest: firstQuest.key, outcome: 'completed' }])} className={SMALL_BUTTON}>+ QUEST OUTCOME</button>
			)}
		</div>
	);
}

const REWARD_SOURCES = [['none', 'No reward'], ['resident', 'From a resident'], ['object', 'From an object']] as const;

function QuestRewardEditor({ value, onChange, options, errorsAt }: QuestRewardEditorProps) {
	const givingObject = value?.from?.object;
	const source = value?.from?.resident !== undefined ? 'resident' : givingObject !== undefined ? 'object' : 'none';
	const regionsWithObjects = options.regions.filter((region) => region.objects.length > 0);
	const objectRegion = regionsWithObjects.find((region) => region.id === givingObject?.region) ?? null;
	const choose = (next: (typeof REWARD_SOURCES)[number][0]) => {
		if (next === 'none') return onChange(null);
		const prose = value?.prose ?? '';
		if (next === 'resident') return onChange({ from: { resident: options.residents[0]?.id ?? null }, prose });
		const region = regionsWithObjects[0];
		return onChange({ from: { object: { region: region?.id ?? null, object: region?.objects[0]?.id ?? null } }, prose });
	};
	const chooseRegion = (regionId: number) => {
		if (!value) return;
		const region = regionsWithObjects.find((candidate) => candidate.id === regionId);
		onChange({ ...value, from: { object: { region: regionId, object: region?.objects[0]?.id ?? null } } });
	};

	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center gap-1">
				{REWARD_SOURCES.map(([key, label]) => (
					<button key={key} type="button" onClick={() => choose(key)} className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border cursor-pointer transition-colors ${source === key ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}>
						{label}
					</button>
				))}
				{source === 'resident' && value && (
					<select value={value.from.resident ?? ''} onChange={(event) => onChange({ ...value, from: { resident: Number(event.target.value) } })} className={`${FIELD_INPUT} w-auto ml-2`} aria-label="Reward giver">
						{options.residents.map((resident) => <option key={resident.id} value={resident.id}>{resident.name}</option>)}
					</select>
				)}
				{value && givingObject && source === 'object' && (
					<>
						<select value={givingObject.region ?? ''} onChange={(event) => chooseRegion(Number(event.target.value))} className={`${FIELD_INPUT} w-auto ml-2`} aria-label="Reward region">
							{regionsWithObjects.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
						</select>
						<select value={givingObject.object ?? ''} onChange={(event) => onChange({ ...value, from: { object: { ...givingObject, object: event.target.value } } })} className={`${FIELD_INPUT} w-auto`} aria-label="Reward object">
							{(objectRegion?.objects ?? []).map((object) => <option key={object.id} value={object.id}>{object.name}</option>)}
						</select>
					</>
				)}
			</div>
			{source !== 'none' && value && (
				<textarea
					value={value.prose ?? ''}
					onChange={(event) => onChange({ ...value, prose: event.target.value })}
					rows={3}
					placeholder="Once the quest is complete, give a reward based on the user's score: a spray can for a low score, a Compliance Unit plating for a high one. Thank them accordingly."
					className={`${FIELD_INPUT} resize-none placeholder:text-fg-3/60`}
				/>
			)}
			<FieldErrors messages={errorsAt('reward', true)} />
		</div>
	);
}

function OptionalCondition({ label, emptyLabel, value, onChange, options, context, path, errorsAt }: OptionalConditionProps) {
	const [editing, setEditing] = useState(value !== null);
	const custom = editing || value !== null;
	const choices: [isCustom: boolean, text: string][] = [[false, emptyLabel], [true, 'A condition']];

	return (
		<div>
			<p className={FIELD_LABEL}>{label}</p>
			<div className="flex gap-1 mb-2">
				{choices.map(([isCustom, text]) => (
					<button key={text} type="button" onClick={() => { setEditing(isCustom); if (!isCustom) onChange(null); }} className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border cursor-pointer transition-colors ${custom === isCustom ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}>
						{text}
					</button>
				))}
			</div>
			{custom ? <ConditionBuilder value={value} onChange={onChange} options={options} context={context} path={path} errorsAt={errorsAt} /> : <FieldErrors messages={errorsAt(path, true)} />}
		</div>
	);
}

/** What the giver checks, and the question they weigh, before offering the quest. */
function OfferConditions({ start, onChange, options, context, errorsAt }: OfferConditionsProps) {
	return (
		<div className="mt-3 border-l-2 border-accent/40 pl-3 space-y-3">
			<p className="text-fg-3 text-xs">The giver checks these and decides alone whether to offer.</p>
			<OptionalCondition label="Offer when" emptyLabel="Any time" value={start.offerWhen ?? null} onChange={(value) => onChange({ ...start, offerWhen: value })} options={options} context={{ ...context, types: OFFER_WHEN_CONDITION_TYPES }} path="start.offerWhen" errorsAt={errorsAt} />
			<div>
				<label className={FIELD_LABEL}>Offer question <span className={HINT}>(optional)</span></label>
				<textarea value={start.offerQuestion ?? ''} onChange={(event) => onChange({ ...start, offerQuestion: event.target.value === '' ? null : event.target.value })} rows={2} placeholder="Has the user shown they can keep a secret?" className={`${FIELD_INPUT} resize-none placeholder:text-fg-3/60`} />
				<FieldErrors messages={errorsAt('start.offerQuestion')} />
			</div>
		</div>
	);
}

/**
 * Writes one quest, in a form or as raw JSON. The server checks the
 * definition against the world and answers with problems by path.
 */
export default function QuestEditor({ worldId, quest, options, campaigns = [], onSaved, onCancel }: QuestEditorProps) {
	const dispatch = useAppDispatch();
	const [draft, setDraft] = useState(() => toDraft(quest));
	const [previous, setPrevious] = useState(quest);
	const [mode, setMode] = useState<EditingMode>('form');
	const [jsonText, setJsonText] = useState('');
	const [jsonError, setJsonError] = useState<string | null>(null);
	const [errors, setErrors] = useState<FieldMessages>({});
	const [warnings, setWarnings] = useState<string[]>([]);
	const [isSaving, setIsSaving] = useState(false);

	if (previous !== quest) {
		setPrevious(quest);
		setDraft(toDraft(quest));
		setErrors({});
	}

	const { definition } = draft;
	const { start } = definition;
	const setDefinition = <Field extends keyof QuestDefinition>(field: Field, value: QuestDefinition[Field]) => setDraft((current) => ({ ...current, definition: { ...current.definition, [field]: value } }));
	const errorsAt: ErrorsAt = (path, nested = false) => Object.entries(errors)
		.filter(([key]) => key === `definition.${path}` || (nested && key.startsWith(`definition.${path}.`)))
		.flatMap(([, messages]) => messages);
	const unplaced = Object.entries(errors)
		.filter(([key]) => key.startsWith('definition') && !FIELD_PATH.test(key.replace(/^definition\.?/, '')))
		.flatMap(([, messages]) => messages);

	const beats = definition.beats ?? [];
	const context: ConditionContext = {
		questKey: draft.key,
		flags: [...new Set(beats.flatMap((beat) => (beat.grants ?? []).map((grant) => grant.flag)).filter(Boolean))],
		questions: beats.flatMap((beat) => beat.questions ?? []).filter((question) => question.id),
		beats: beats.filter((beat) => beat.id),
		types: EVERYWHERE_CONDITION_TYPES,
	};

	const switchMode = (next: EditingMode) => {
		if (next === mode) return;
		if (next === 'json') {
			setJsonText(JSON.stringify(definition, null, 2));
			setJsonError(null);
			setMode('json');
			return;
		}
		try {
			const parsed: unknown = JSON.parse(jsonText);
			const problem = shapeProblem(parsed);
			if (problem) return setJsonError(problem);
			setDraft((current) => ({ ...current, definition: { ...NEW_DEFINITION, ...(parsed as Partial<QuestDefinition>) } }));
			setMode('form');
		} catch (error) {
			setJsonError(`Not valid JSON: ${failureReason(error, 'unknown error')}`);
		}
	};

	const save = async () => {
		let saving: unknown = definition;
		if (mode === 'json') {
			try {
				saving = JSON.parse(jsonText);
			} catch (error) {
				return setJsonError(`Not valid JSON: ${failureReason(error, 'unknown error')}`);
			}
		}
		setIsSaving(true);
		try {
			const payload = { key: draft.key.trim(), title: draft.title.trim(), campaignId: draft.campaignId, definition: saving };
			const body = await readJson<{ quest: Quest; warnings?: string[] }>(quest
				? await api.patch(route('worlds.quests.update', { world: worldId, quest: quest.id }), payload)
				: await api.post(route('worlds.quests.store', { world: worldId }), payload));
			setErrors({});
			setWarnings(body.warnings ?? []);
			dispatch(toastShown(`${body.quest.title} saved`, 'success'));
			await onSaved(body.quest);
		} catch (error) {
			const messages = errorFields(error);
			setErrors(messages ?? {});
			dispatch(toastShown(messages ? 'The quest has problems; they are shown on the fields.' : failureReason(error, 'Failed to save the quest'), 'error'));
		} finally {
			setIsSaving(false);
		}
	};

	const canSave = draft.key.trim() !== '' && draft.title.trim() !== '' && !isSaving;

	return (
		<div className="space-y-4">
			<div className="flex items-start gap-3">
				<div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_16rem] gap-3">
					<div>
						<label className={FIELD_LABEL}>Title</label>
						<input value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="The Flooded Mill" className={`${FIELD_INPUT} placeholder:text-fg-3/60`} />
						<FieldErrors messages={errors.title} />
					</div>
					<div>
						<label className={FIELD_LABEL}>Key <span className={HINT}>(what other quests name)</span></label>
						<input value={draft.key} onChange={(event) => setDraft((current) => ({ ...current, key: event.target.value }))} placeholder="the-flooded-mill" className={`${FIELD_INPUT} placeholder:text-fg-3/60`} />
						<FieldErrors messages={errors.key} />
					</div>
				</div>
				<div className="flex gap-1 pt-5">
					{EDITING_MODES.map((option) => (
						<button key={option} type="button" onClick={() => switchMode(option)} className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border transition-colors cursor-pointer ${mode === option ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}>
							{option === 'form' ? 'Form' : 'JSON'}
						</button>
					))}
				</div>
			</div>

			{campaigns.length > 0 && (
				<div className="max-w-sm">
					<label className={FIELD_LABEL}>Campaign</label>
					<select value={draft.campaignId ?? ''} onChange={(event) => setDraft((current) => ({ ...current, campaignId: event.target.value === '' ? null : Number(event.target.value) }))} className={FIELD_INPUT}>
						<option value="">— none —</option>
						{campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title}</option>)}
					</select>
					<FieldErrors messages={errors.campaignId} />
				</div>
			)}

			{unplaced.length > 0 && (
				<div className="border border-danger/40 bg-danger/5 px-3 py-2 space-y-0.5 hud-enter-fade">
					{unplaced.map((message) => <p key={message} className="text-danger text-xs">{message}</p>)}
				</div>
			)}

			{mode === 'json' ? (
				<div>
					<textarea value={jsonText} onChange={(event) => { setJsonText(event.target.value); setJsonError(null); }} rows={24} spellCheck={false} className={`${FIELD_INPUT} resize-y font-mono text-xs`} aria-label="Definition as JSON" />
					{jsonError && <p className="text-danger text-[0.65rem] tracking-[0.05em] mt-1">{jsonError}</p>}
					{Object.keys(errors).length > 0 && (
						<div className="mt-2 space-y-0.5">
							{Object.entries(errors).filter(([key]) => key.startsWith('definition.')).map(([key, messages]) => <p key={key} className="text-danger text-[0.65rem]"><span className="text-fg-3">{key.replace(/^definition\./, '')}</span> — {messages.join(' ')}</p>)}
						</div>
					)}
				</div>
			) : (
				<div className="space-y-4">
					<div>
						<label className={FIELD_LABEL}>Description</label>
						<textarea value={definition.description} onChange={(event) => setDefinition('description', event.target.value)} rows={2} placeholder="The mill flooded, and the village blames the miller." className={`${FIELD_INPUT} resize-none placeholder:text-fg-3/60`} />
						<FieldErrors messages={errorsAt('description')} />
					</div>

					<div>
						<p className={FIELD_LABEL}>Starts</p>
						<div className="flex flex-wrap items-center gap-1">
							{START_MODES.map(([value, label]) => (
								<button key={value} type="button" onClick={() => setDefinition('start', newStart(value, options))} className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border cursor-pointer transition-colors ${start?.mode === value ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}>
									{label}
								</button>
							))}
							{start?.mode === 'offer' && (
								<select value={start.giver ?? ''} onChange={(event) => setDefinition('start', { ...start, giver: Number(event.target.value) })} className={`${FIELD_INPUT} w-auto ml-2`} aria-label="Giver">
									{options.residents.map((resident) => <option key={resident.id} value={resident.id}>{resident.name}</option>)}
								</select>
							)}
						</div>
						{start?.mode === 'condition' && (
							<div className="mt-2"><ConditionBuilder value={start.when ?? null} onChange={(value) => setDefinition('start', { mode: 'condition', when: value })} options={options} context={{ ...context, types: EVERYWHERE_CONDITION_TYPES.filter((type) => !['beat', 'question'].includes(type)) }} path="start.when" errorsAt={errorsAt} /></div>
						)}
						{start?.mode === 'offer' && <OfferConditions start={start} onChange={(value) => setDefinition('start', value)} options={options} context={context} errorsAt={errorsAt} />}
						<FieldErrors messages={['start', 'start.mode', 'start.giver'].flatMap((path) => errorsAt(path))} />
					</div>

					<div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-start">
						<div>
							<p className={FIELD_LABEL}>Requires</p>
							<Requirements requires={definition.requires ?? []} onChange={(value) => setDefinition('requires', value)} options={{ ...options, quests: options.quests.filter((candidate) => candidate.key !== quest?.key) }} errorsAt={errorsAt} />
						</div>
						<label className="flex items-center gap-3 text-fg-2 text-sm pt-5">
							<Toggle checked={definition.repeatable ?? false} onChange={() => setDefinition('repeatable', !(definition.repeatable ?? false))} />
							<span>Can be played again</span>
						</label>
					</div>

					<p className={SECTION}><span>BEATS</span><span className="h-px flex-1 bg-line-1" /></p>
					<div className="space-y-3">
						{beats.map((beat, index) => (
							<QuestBeatEditor
								key={index}
								beat={beat}
								index={index}
								beats={beats}
								onChange={(value) => setDefinition('beats', beats.map((current, position) => (position === index ? value : current)))}
								onRemove={() => setDefinition('beats', beats.filter((_, position) => position !== index))}
								options={options}
								context={context}
								errorsAt={errorsAt}
							/>
						))}
						<button type="button" onClick={() => setDefinition('beats', [...beats, newBeat()])} className="w-full border border-dashed border-line-1 px-3 py-2 text-[0.7rem] tracking-[0.1em] text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer">+ BEAT</button>
					</div>

					<div className="grid grid-cols-1 gap-4">
						<OptionalCondition label="Completes when" emptyLabel="Every beat is finished" value={definition.complete ?? null} onChange={(value) => setDefinition('complete', value)} options={options} context={context} path="complete" errorsAt={errorsAt} />
						<OptionalCondition label="Fails when" emptyLabel="Never" value={definition.fail ?? null} onChange={(value) => setDefinition('fail', value)} options={options} context={context} path="fail" errorsAt={errorsAt} />
					</div>

					<p className={SECTION}><span>ENDING</span><span className="h-px flex-1 bg-line-1" /></p>
					<RubricEditor value={definition.rubric} onChange={(value) => setDefinition('rubric', value)} errorsAt={errorsAt} />

					<p className={SECTION}><span>REWARD</span><span className="h-px flex-1 bg-line-1" /></p>
					<QuestRewardEditor value={definition.reward ?? null} onChange={(value) => setDefinition('reward', value)} options={options} errorsAt={errorsAt} />
				</div>
			)}

			{warnings.length > 0 && (
				<div className="border border-warning/40 bg-warning/5 px-3 py-2 space-y-0.5">
					{warnings.map((warning) => <p key={warning} className="text-warning text-xs">{warning}</p>)}
				</div>
			)}

			<FormActions saveLabel={isSaving ? 'SAVING...' : quest ? 'SAVE QUEST' : 'CREATE QUEST'} canSave={canSave} onSave={() => void save()} onCancel={onCancel} />
		</div>
	);
}

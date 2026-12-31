import { CONDITION_TYPES } from '../../../utils/world/questConditionTypes.ts';
import { FieldErrors } from './RubricEditor.tsx';
import type { ErrorsAt } from './RubricEditor.tsx';
import type { QuestOptions } from '../../../hooks/world/useQuestOptions.ts';
import type { Condition, ConditionKind } from '../../../types/world.ts';

type GroupNode = Extract<Condition, { all: unknown } | { any: unknown } | { not: unknown }>;

type LeafNode = Exclude<Condition, GroupNode>;

type GroupMode = 'all' | 'any' | 'none';

/** The details of one kind of condition. */
type Details<Kind extends ConditionKind> = Kind extends unknown ? Extract<Condition, Record<Kind, unknown>>[Kind] : never;

/** What the conditions of a tree can name. One that belongs to no quest is `outsideQuest`: its flags always name the quest they came from. */
export interface ConditionContext {
	questKey: string | null;
	flags: string[];
	questions: { id: string; text: string }[];
	beats: { id: string }[];
	types: ConditionKind[];
	outsideQuest?: boolean;
}

interface PickerProps {
	options: QuestOptions;
	value: number | null;
	onChange: (id: number | null) => void;
}

interface QuestSelectProps {
	options: QuestOptions;
	context: ConditionContext;
	value: string;
	onChange: (questKey: string) => void;
}

interface AtLeastProps {
	value: number | undefined;
	onChange: (atLeast: number) => void;
}

interface DetailsProps<Kind extends ConditionKind> {
	options: QuestOptions;
	value: Details<Kind>;
	onChange: (value: Details<Kind>) => void;
}

interface FlagFieldsProps extends DetailsProps<'flag'> {
	context: ConditionContext;
}

interface ConditionRowFieldsProps {
	node: LeafNode;
	onChange: (node: LeafNode) => void;
	options: QuestOptions;
	context: ConditionContext;
}

interface ConditionRowProps extends ConditionRowFieldsProps {
	onRemove: () => void;
	path: string;
	errorsAt: ErrorsAt;
}

interface ConditionGroupProps {
	node: GroupNode;
	onChange: (node: GroupNode) => void;
	onRemove: (() => void) | null;
	options: QuestOptions;
	context: ConditionContext;
	depth: number;
	path: string;
	/** Whether the group is only shown around a single condition, or none, that the definition holds without it. */
	wrapped: boolean;
	errorsAt: ErrorsAt;
}

interface ConditionBuilderProps {
	value: Condition | null;
	onChange: (value: Condition | null) => void;
	options: QuestOptions;
	context: ConditionContext;
	path?: string;
	errorsAt?: ErrorsAt;
}

const SELECT = 'bg-bg-1 border border-line-1 text-accent text-sm px-2 py-1.5 outline-none focus:border-accent/50 transition-colors min-w-0';
const SMALL_BUTTON = 'text-[0.65rem] tracking-[0.1em] px-2 py-1 border border-dashed border-line-1 text-fg-3 hover:text-accent hover:border-accent/50 transition-colors cursor-pointer';

const GROUP_LABELS: Record<GroupMode, string> = { all: 'All of', any: 'Any of', none: 'None of' };
const SENTIMENT_BOUNDS = [['atLeast', 'at least'], ['atMost', 'at most'], ['between', 'between']] as const;
type SentimentBound = (typeof SENTIMENT_BOUNDS)[number][0];

const QUEST_STATES = [['offered', 'Offered'], ['active', 'Active'], ['declined', 'Declined'], ['abandoned', 'Abandoned']] as const;
const OBJECT_STATES = [['passable', 'Passable']] as const;
const NO_ERRORS: ErrorsAt = () => [];

function isGroup(node: Condition | null): node is GroupNode {
	return node !== null && typeof node === 'object' && ('all' in node || 'any' in node || 'not' in node);
}

function groupMode(node: GroupNode): GroupMode {
	if ('all' in node) return 'all';
	if ('any' in node) return 'any';
	return 'none';
}

function groupChildren(node: GroupNode): (Condition | null)[] {
	if ('all' in node) return node.all;
	if ('any' in node) return node.any;
	return node.not && 'any' in node.not ? node.not.any : [node.not];
}

function makeGroup(mode: GroupMode, children: (Condition | null)[]): GroupNode {
	if (mode === 'all') return { all: children };
	if (mode === 'any') return { any: children };
	return { not: { any: children } };
}

/** Where each child of a group sits in the definition, as the server's errors name it. */
function childPath(node: GroupNode, path: string, index: number, wrapped: boolean) {
	if (wrapped) return path;
	if ('all' in node) return `${path}.all.${index}`;
	if ('any' in node) return `${path}.any.${index}`;
	return node.not && 'any' in node.not ? `${path}.not.any.${index}` : `${path}.not`;
}

function wholeNumber(value: string, minimum: number) {
	return Math.max(minimum, Math.floor(Number(value) || 0));
}

function sentimentNumber(value: string) {
	return Math.min(10, Math.max(-10, Math.round((Number(value) || 0) * 10) / 10));
}

function firstActivity(region: QuestOptions['regions'][number] | undefined) {
	const object = region?.objects.find((candidate) => candidate.activities.length > 0);
	return { object: object?.id ?? '', activity: object?.activities[0]?.id ?? '' };
}

/** A new condition of the type, filled with the first choice the world offers. */
function defaultCondition(type: ConditionKind, options: QuestOptions, context: ConditionContext): LeafNode {
	const region = options.regions[0];
	const residentId = options.residents[0]?.id ?? null;
	const factId = options.facts[0]?.id ?? null;
	switch (type) {
		case 'enterRegion': return { enterRegion: region?.id ?? null };
		case 'enterZone': return { enterZone: { region: region?.id ?? null, zone: region?.zones[0]?.id ?? '' } };
		case 'talkTo': return { talkTo: residentId };
		case 'use': return { use: { region: region?.id ?? null, ...firstActivity(region) } };
		case 'residentDid': return { residentDid: { resident: residentId, region: region?.id ?? null, ...firstActivity(region) } };
		case 'has': return { has: { item: options.items[0]?.id ?? null, atLeast: 1 } };
		case 'credits': return { credits: { atLeast: 1 } };
		case 'knows': return { knows: factId };
		case 'acknowledged': return { acknowledged: { fact: factId, resident: residentId } };
		case 'flag': return context.outsideQuest ? { flag: { quest: options.quests[0]?.key ?? '', name: options.quests[0]?.flags[0] ?? '' } } : { flag: context.flags[0] ?? '' };
		case 'question': return { question: context.questions[0]?.id ?? '' };
		case 'sentiment': return { sentiment: { resident: residentId, kind: options.sentiments[0] ?? '', atLeast: 1 } };
		case 'questState': return { questState: { quest: context.questKey || options.quests[0]?.key || '', state: 'declined' } };
		case 'declinedTimes': return { declinedTimes: { quest: context.questKey || options.quests[0]?.key || '', atLeast: 1 } };
		case 'gaveTo': return { gaveTo: { resident: residentId, item: options.items[0]?.id ?? null, atLeast: 1 } };
		case 'spentWith': return { spentWith: { resident: residentId, atLeast: 1 } };
		case 'messagesWith': return { messagesWith: { resident: residentId, atLeast: 1 } };
		case 'giverIn': return { giverIn: { region: region?.id ?? null, zone: region?.zones[0]?.id ?? '' } };
		case 'othersInTheZone': return { othersInTheZone: { nobody: true } };
		case 'objectState': return { objectState: OBJECT_STATES[0][0] };
		case 'narrator': return { narrator: { requirement: '', outcome: '' } };
		case 'beat': return { beat: context.beats[0]?.id ?? '' };
	}
}

function toNumber(value: string) {
	return value === '' ? null : Number(value);
}

function RegionSelect({ options, value, onChange }: PickerProps) {
	return (
		<select value={value ?? ''} onChange={(event) => onChange(toNumber(event.target.value))} className={SELECT} aria-label="Region">
			{options.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
		</select>
	);
}

function ResidentSelect({ options, value, onChange }: PickerProps) {
	return (
		<select value={value ?? ''} onChange={(event) => onChange(toNumber(event.target.value))} className={SELECT} aria-label="Resident">
			{options.residents.map((resident) => <option key={resident.id} value={resident.id}>{resident.name}</option>)}
		</select>
	);
}

function FactPicker({ options, value, onChange }: PickerProps) {
	return (
		<select value={value ?? ''} onChange={(event) => onChange(toNumber(event.target.value))} className={SELECT} aria-label="Fact">
			{options.facts.map((fact) => <option key={fact.id} value={fact.id}>{fact.holderName}: {fact.topic}</option>)}
		</select>
	);
}

function ItemSelect({ options, value, onChange }: PickerProps) {
	return (
		<select value={value ?? ''} onChange={(event) => onChange(toNumber(event.target.value))} className={SELECT} aria-label="Item">
			{options.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
		</select>
	);
}

/** Any quest of the world, the one being written first. */
function QuestSelect({ options, context, value, onChange }: QuestSelectProps) {
	const others = options.quests.filter((quest) => quest.key !== context.questKey);
	return (
		<select value={value} onChange={(event) => onChange(event.target.value)} className={`${SELECT} max-w-xs`} aria-label="Quest">
			{context.questKey && <option value={context.questKey}>This quest</option>}
			{others.map((quest) => <option key={quest.key} value={quest.key}>{quest.title}</option>)}
		</select>
	);
}

function AtLeast({ value, onChange }: AtLeastProps) {
	return (
		<>
			<span className="text-fg-3 text-xs">at least</span>
			<input type="number" min={1} step={1} value={value} onWheel={(event) => event.currentTarget.blur()} onChange={(event) => onChange(wholeNumber(event.target.value, 1))} className={`${SELECT} w-20`} aria-label="At least" />
		</>
	);
}

/** How much the player has dealt with a resident. */
function DealingsFields({ options, value, onChange }: DetailsProps<'spentWith' | 'messagesWith'>) {
	return (
		<>
			<ResidentSelect options={options} value={value.resident} onChange={(resident) => onChange({ ...value, resident })} />
			<AtLeast value={value.atLeast} onChange={(atLeast) => onChange({ ...value, atLeast })} />
		</>
	);
}

function ZoneFields({ options, value, onChange }: DetailsProps<'enterZone' | 'giverIn'>) {
	const region = options.regions.find((candidate) => candidate.id === value.region);
	return (
		<>
			<RegionSelect options={options} value={value.region} onChange={(regionId) => onChange({ region: regionId, zone: options.regions.find((candidate) => candidate.id === regionId)?.zones[0]?.id ?? '' })} />
			<select value={value.zone} onChange={(event) => onChange({ ...value, zone: event.target.value })} className={SELECT} aria-label="Zone">
				{region?.zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
			</select>
		</>
	);
}

function SentimentFields({ options, value, onChange }: DetailsProps<'sentiment'>) {
	const bound = 'atLeast' in value && 'atMost' in value ? 'between' : 'atMost' in value ? 'atMost' : 'atLeast';
	const setBound = (next: SentimentBound) => {
		const low = value.atLeast ?? value.atMost ?? 0;
		const high = value.atMost ?? value.atLeast ?? 0;
		const base = { resident: value.resident, kind: value.kind };
		if (next === 'between') return onChange({ ...base, atLeast: Math.min(low, high), atMost: Math.max(low, high) });
		return onChange(next === 'atLeast' ? { ...base, atLeast: low } : { ...base, atMost: high });
	};
	const number = (key: 'atLeast' | 'atMost', label: string) => (
		<input type="number" min={-10} max={10} step={0.5} value={value[key]} onWheel={(event) => event.currentTarget.blur()} onChange={(event) => onChange({ ...value, [key]: sentimentNumber(event.target.value) })} className={`${SELECT} w-20`} aria-label={label} />
	);

	return (
		<>
			<ResidentSelect options={options} value={value.resident} onChange={(resident) => onChange({ ...value, resident })} />
			<select value={value.kind} onChange={(event) => onChange({ ...value, kind: event.target.value })} className={SELECT} aria-label="Sentiment">
				{options.sentiments.map((name) => <option key={name} value={name}>{name}</option>)}
			</select>
			<select value={bound} onChange={(event) => setBound(event.target.value as SentimentBound)} className={SELECT} aria-label="Bound">
				{SENTIMENT_BOUNDS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
			</select>
			{bound !== 'atMost' && number('atLeast', 'At least')}
			{bound === 'between' && <span className="text-fg-3 text-xs">and</span>}
			{bound !== 'atLeast' && number('atMost', 'At most')}
		</>
	);
}

function OthersInTheZoneFields({ options, value, onChange }: DetailsProps<'othersInTheZone'>) {
	const nobody = 'nobody' in value;
	return (
		<>
			<select value={nobody ? 'nobody' : 'resident'} onChange={(event) => onChange(event.target.value === 'nobody' ? { nobody: true } : { resident: options.residents[0]?.id ?? null })} className={SELECT} aria-label="Who">
				<option value="resident">a named resident</option>
				<option value="nobody">no one besides the giver</option>
			</select>
			{!nobody && <ResidentSelect options={options} value={value.resident} onChange={(resident) => onChange({ resident })} />}
		</>
	);
}

function ActivityFields({ options, value, onChange }: DetailsProps<'use'>) {
	const region = options.regions.find((candidate) => candidate.id === value.region);
	const objects = region?.objects.filter((object) => object.activities.length > 0) ?? [];
	const object = objects.find((candidate) => candidate.id === value.object);

	return (
		<>
			<RegionSelect options={options} value={value.region} onChange={(regionId) => onChange({ ...value, region: regionId, ...firstActivity(options.regions.find((candidate) => candidate.id === regionId)) })} />
			<select value={value.object} onChange={(event) => onChange({ ...value, object: event.target.value, activity: objects.find((candidate) => candidate.id === event.target.value)?.activities[0]?.id ?? '' })} className={SELECT} aria-label="Object">
				{objects.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
			</select>
			<select value={value.activity} onChange={(event) => onChange({ ...value, activity: event.target.value })} className={SELECT} aria-label="Activity">
				{object?.activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.name}</option>)}
			</select>
		</>
	);
}

function FlagFields({ value, onChange, options, context }: FlagFieldsProps) {
	const isOwn = typeof value === 'string';
	const source = isOwn ? '' : value.quest;
	const suggestions = isOwn ? context.flags : options.quests.find((quest) => quest.key === source)?.flags ?? [];
	const name = isOwn ? value : value.name;
	const listId = `flags-${source || 'own'}`;

	return (
		<>
			<select value={source} onChange={(event) => onChange(event.target.value === '' ? name : { quest: event.target.value, name })} className={SELECT} aria-label="Flag of">
				{!context.outsideQuest && <option value="">This quest</option>}
				{options.quests.filter((quest) => quest.key !== context.questKey).map((quest) => <option key={quest.key} value={quest.key}>{quest.title}</option>)}
			</select>
			<input list={listId} value={name} onChange={(event) => onChange(isOwn ? event.target.value : { quest: source, name: event.target.value })} placeholder="flagName" className={`${SELECT} w-36 placeholder:text-fg-3/60`} aria-label="Flag name" />
			<datalist id={listId}>{suggestions.map((flag) => <option key={flag} value={flag} />)}</datalist>
		</>
	);
}

function ConditionFields({ node, onChange, options, context }: ConditionRowFieldsProps) {
	if ('enterRegion' in node) return <RegionSelect options={options} value={node.enterRegion} onChange={(enterRegion) => onChange({ enterRegion })} />;
	if ('talkTo' in node) return <ResidentSelect options={options} value={node.talkTo} onChange={(talkTo) => onChange({ talkTo })} />;
	if ('knows' in node) return <FactPicker options={options} value={node.knows} onChange={(knows) => onChange({ knows })} />;
	if ('enterZone' in node) return <ZoneFields options={options} value={node.enterZone} onChange={(enterZone) => onChange({ enterZone })} />;
	if ('giverIn' in node) return <ZoneFields options={options} value={node.giverIn} onChange={(giverIn) => onChange({ giverIn })} />;
	if ('use' in node) return <ActivityFields options={options} value={node.use} onChange={(use) => onChange({ use })} />;
	if ('othersInTheZone' in node) return <OthersInTheZoneFields options={options} value={node.othersInTheZone} onChange={(othersInTheZone) => onChange({ othersInTheZone })} />;
	if ('sentiment' in node) return <SentimentFields options={options} value={node.sentiment} onChange={(sentiment) => onChange({ sentiment })} />;
	if ('flag' in node) return <FlagFields value={node.flag} onChange={(flag) => onChange({ flag })} options={options} context={context} />;
	if ('residentDid' in node) {
		const { residentDid } = node;
		return (
			<>
				<ResidentSelect options={options} value={residentDid.resident} onChange={(resident) => onChange({ residentDid: { ...residentDid, resident } })} />
				<ActivityFields options={options} value={residentDid} onChange={(use) => onChange({ residentDid: { ...residentDid, ...use } })} />
			</>
		);
	}
	if ('has' in node) {
		const { has } = node;
		return (
			<>
				<ItemSelect options={options} value={has.item} onChange={(item) => onChange({ has: { ...has, item } })} />
				<AtLeast value={has.atLeast} onChange={(atLeast) => onChange({ has: { ...has, atLeast } })} />
			</>
		);
	}
	if ('questState' in node) {
		const { questState } = node;
		return (
			<>
				<QuestSelect options={options} context={context} value={questState.quest} onChange={(quest) => onChange({ questState: { ...questState, quest } })} />
				<span className="text-fg-3 text-xs">is</span>
				<select value={questState.state} onChange={(event) => onChange({ questState: { ...questState, state: event.target.value } })} className={SELECT} aria-label="State">
					{QUEST_STATES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
				</select>
			</>
		);
	}
	if ('declinedTimes' in node) {
		const { declinedTimes } = node;
		return (
			<>
				<QuestSelect options={options} context={context} value={declinedTimes.quest} onChange={(quest) => onChange({ declinedTimes: { ...declinedTimes, quest } })} />
				<AtLeast value={declinedTimes.atLeast} onChange={(atLeast) => onChange({ declinedTimes: { ...declinedTimes, atLeast } })} />
			</>
		);
	}
	if ('gaveTo' in node) {
		const { gaveTo } = node;
		return (
			<>
				<ResidentSelect options={options} value={gaveTo.resident} onChange={(resident) => onChange({ gaveTo: { ...gaveTo, resident } })} />
				<ItemSelect options={options} value={gaveTo.item} onChange={(item) => onChange({ gaveTo: { ...gaveTo, item } })} />
				<AtLeast value={gaveTo.atLeast} onChange={(atLeast) => onChange({ gaveTo: { ...gaveTo, atLeast } })} />
			</>
		);
	}
	if ('spentWith' in node) return <DealingsFields options={options} value={node.spentWith} onChange={(spentWith) => onChange({ spentWith })} />;
	if ('messagesWith' in node) return <DealingsFields options={options} value={node.messagesWith} onChange={(messagesWith) => onChange({ messagesWith })} />;
	if ('credits' in node) {
		return (
			<>
				<span className="text-fg-3 text-xs">at least</span>
				<input type="number" min={0} value={node.credits.atLeast} onWheel={(event) => event.currentTarget.blur()} onChange={(event) => onChange({ credits: { atLeast: Math.max(0, Math.floor(Number(event.target.value))) } })} className={`${SELECT} w-24`} aria-label="At least" />
			</>
		);
	}
	if ('acknowledged' in node) {
		const { acknowledged } = node;
		return (
			<>
				<ResidentSelect options={options} value={acknowledged.resident} onChange={(resident) => onChange({ acknowledged: { ...acknowledged, resident } })} />
				<span className="text-fg-3 text-xs">learned</span>
				<FactPicker options={options} value={acknowledged.fact} onChange={(fact) => onChange({ acknowledged: { ...acknowledged, fact } })} />
			</>
		);
	}
	if ('objectState' in node) {
		return (
			<select value={node.objectState} onChange={(event) => onChange({ objectState: event.target.value })} className={SELECT} aria-label="Object state">
				{OBJECT_STATES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
			</select>
		);
	}
	if ('narrator' in node) {
		const { narrator } = node;
		return (
			<div className="flex w-full flex-col gap-2">
				<textarea value={narrator.requirement} onChange={(event) => onChange({ narrator: { ...narrator, requirement: event.target.value } })} rows={2} placeholder="Requirement: opens for anyone who can show they work for the Guild." className={`${SELECT} resize-none placeholder:text-fg-3/60`} aria-label="Requirement" />
				<textarea value={narrator.outcome} onChange={(event) => onChange({ narrator: { ...narrator, outcome: event.target.value } })} rows={2} placeholder="Outcome: the terminal shows the last message sent from it." className={`${SELECT} resize-none placeholder:text-fg-3/60`} aria-label="Outcome" />
			</div>
		);
	}
	if ('question' in node) {
		return (
			<select value={node.question} onChange={(event) => onChange({ question: event.target.value })} className={`${SELECT} max-w-md`} aria-label="Question">
				{context.questions.map((question) => <option key={question.id} value={question.id}>{question.text || question.id}</option>)}
			</select>
		);
	}
	return (
		<select value={node.beat} onChange={(event) => onChange({ beat: event.target.value })} className={SELECT} aria-label="Beat">
			{context.beats.map((beat) => <option key={beat.id} value={beat.id}>{beat.id}</option>)}
		</select>
	);
}

function ConditionRow({ node, onChange, onRemove, options, context, path, errorsAt }: ConditionRowProps) {
	const type = Object.keys(node)[0] as ConditionKind;
	const described = CONDITION_TYPES.find((candidate) => candidate.type === type);

	return (
		<div className="hud-enter-fade">
			<div className="flex flex-wrap items-center gap-2">
				<select value={type} onChange={(event) => onChange(defaultCondition(event.target.value as ConditionKind, options, context))} className={`${SELECT} text-fg-1`} aria-label="Condition type">
					{CONDITION_TYPES.filter((candidate) => context.types.includes(candidate.type) || candidate.type === type).map((candidate) => <option key={candidate.type} value={candidate.type}>{candidate.label}</option>)}
				</select>
				<ConditionFields node={node} onChange={onChange} options={options} context={context} />
				{described?.offerOnly && <span className="text-[0.6rem] tracking-[0.1em] uppercase px-1.5 py-0.5 border border-accent/40 text-accent">Offer when only</span>}
				<button type="button" onClick={onRemove} className="text-fg-3 hover:text-danger text-xs px-1 cursor-pointer transition-colors" aria-label="Remove condition">✕</button>
			</div>
			{described?.description && <p className="text-fg-3 text-[0.65rem] mt-1">{described.description}</p>}
			<FieldErrors messages={errorsAt(path, true)} />
		</div>
	);
}

function ConditionGroup({ node, onChange, onRemove, options, context, depth, path, wrapped, errorsAt }: ConditionGroupProps) {
	const mode = groupMode(node);
	const children = groupChildren(node);
	const setChildren = (next: (Condition | null)[]) => onChange(makeGroup(mode, next));
	const updateChild = (index: number, child: Condition) => setChildren(children.map((current, position) => (position === index ? child : current)));
	const addCondition = () => {
		const [firstType] = context.types;
		if (firstType) setChildren([...children, defaultCondition(firstType, options, context)]);
	};

	return (
		<div className={`border-l-2 pl-3 py-1 space-y-2 ${mode === 'none' ? 'border-danger/50' : 'border-accent/40'}`}>
			<div className="flex items-center gap-2">
				<select value={mode} onChange={(event) => onChange(makeGroup(event.target.value as GroupMode, children))} className={`${SELECT} text-[0.7rem] tracking-[0.1em] uppercase`} aria-label="Group">
					{Object.entries(GROUP_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
				</select>
				{onRemove && <button type="button" onClick={onRemove} className="text-fg-3 hover:text-danger text-xs px-1 cursor-pointer transition-colors" aria-label="Remove group">✕</button>}
			</div>
			{children.length === 0 && <p className="text-fg-3 text-xs italic">No conditions yet.</p>}
			{(!wrapped || children.length === 0) && <FieldErrors messages={errorsAt(path)} />}
			{children.map((child, index) => {
				const shared = { onChange: (next: Condition) => updateChild(index, next), onRemove: () => setChildren(children.toSpliced(index, 1)), options, context, path: childPath(node, path, index, wrapped), errorsAt };
				if (child === null) return <FieldErrors key={index} messages={errorsAt(shared.path, true)} />;
				return isGroup(child) ? <ConditionGroup key={index} node={child} depth={depth + 1} wrapped={false} {...shared} /> : <ConditionRow key={index} node={child} {...shared} />;
			})}
			<div className="flex gap-2">
				<button type="button" onClick={addCondition} className={SMALL_BUTTON}>+ CONDITION</button>
				{depth < 3 && <button type="button" onClick={() => setChildren([...children, { all: [] }])} className={SMALL_BUTTON}>+ GROUP</button>}
			</div>
		</div>
	);
}

/**
 * Edits one condition tree. The top level always shows as a group; a group of
 * one condition is saved as that condition, and an empty one as null.
 * path is where the tree sits in the definition, so each row shows the
 * server's errors for it.
 */
export default function ConditionBuilder({ value, onChange, options, context, path = '', errorsAt = NO_ERRORS }: ConditionBuilderProps) {
	const wrapped = value === null || !isGroup(value);
	const root: GroupNode = value === null ? { all: [] } : isGroup(value) ? value : { all: [value] };
	const emit = (next: GroupNode) => {
		const children = groupChildren(next);
		if (groupMode(next) === 'all' && children.length === 0) return onChange(null);
		if (groupMode(next) === 'all' && children.length === 1) return onChange(children[0] ?? null);
		return onChange(next);
	};

	return <ConditionGroup node={root} onChange={emit} onRemove={null} options={options} context={context} depth={0} path={path} wrapped={wrapped} errorsAt={errorsAt} />;
}


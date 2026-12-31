import { useState } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import Header from '../components/Header.tsx';
import Toggle from '../components/common/fields/Toggle.tsx';
import AssistantMemoryPromptEditor from '../components/assistants/AssistantMemoryPromptEditor.tsx';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import useReloadWhile from '../hooks/useReloadWhile.ts';
import { useConversationMemoryQuery, useSummarizeMemoryMutation, useUnlockMemoryMutation, useUpdateMemoryMutation } from '../store/conversationMemory.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { ConversationMemory } from '../store/conversationMemory.ts';
import type { ConversationOfAssistant } from '../types/chat.ts';
import type { PageStatus } from '../utils/pageStatus.ts';

const SUMMARIZING: PageStatus = { label: 'SUMMARIZING', color: 'text-accent-3', dot: '●', blink: true };

/** The text and the setting of a conversation's memory. Nothing can be changed while a summary is being written, and an unsaved text gives way to it. */
function MemoryForm({ conversation, memory }: { conversation: ConversationOfAssistant; memory: ConversationMemory }) {
	const { long_term_memory: savedText, pending_count: pendingCount, is_summarizing: isLocked, auto_summarize_enabled: autoSummarizeEnabled } = memory;
	const [draft, setDraft] = useState<string | null>(null);
	const [saveText, { isLoading: isSaving }] = useUpdateMemoryMutation();
	const [updateSetting, { isLoading: isTogglingAutoSummarize }] = useUpdateMemoryMutation();
	const [summarize, { isLoading: isSummarizing }] = useSummarizeMemoryMutation();
	const [unlock, { isLoading: isUnlocking }] = useUnlockMemoryMutation();
	const text = draft ?? savedText ?? '';
	if (isLocked && draft !== null) setDraft(null);

	const save = async () => {
		const { data: saved } = await saveText({ ...conversation, changes: { long_term_memory: text }, messages: { success: 'Memory saved', failure: 'Failed to save memory' } });
		if (saved) setDraft(null);
	};

	return (
		<div className="flex-1 overflow-y-auto p-5 custom-scrollbar flex flex-col gap-4">
			<p className="text-fg-3 text-sm">
				Long-term memory for this conversation. It's injected into the assistant's prompt as
				background context, so it can recall things even from messages it no longer directly
				sees. This memory can be edited directly, generated automatically, or a combination of
				both.
			</p>

			<div className="flex items-center gap-3">
				<Toggle
					checked={autoSummarizeEnabled}
					onChange={() => void updateSetting({ ...conversation, changes: { auto_summarize_enabled: !autoSummarizeEnabled }, messages: { failure: 'Failed to update setting' } })}
					disabled={isTogglingAutoSummarize || isLocked}
				/>
				<span className="text-fg-3 text-[0.7rem] tracking-[0.15em] uppercase">
					Auto-summarize every 50 messages
				</span>
			</div>

			{isLocked && (
				<div className="flex items-center justify-between gap-4">
					<p className="text-accent-3 text-sm">
						A summary is being generated in the background. Editing and new summary requests are
						disabled until it finishes — this page will update on its own.
					</p>
					<button
						onClick={() => void unlock(conversation)}
						disabled={isUnlocking}
						className="text-danger hover:opacity-80 transition-opacity text-xs underline shrink-0 cursor-pointer"
					>
						{isUnlocking ? 'CLEARING...' : 'Stuck? Force unlock'}
					</button>
				</div>
			)}

			<textarea
				value={text}
				onChange={(e) => setDraft(e.target.value)}
				disabled={isLocked}
				placeholder="No long-term memory yet. Chat a while, or generate one below."
				className="w-full flex-1 min-h-[50vh] bg-transparent border border-line-1 rounded p-4 text-fg-1 text-sm font-mono resize-none focus:outline-none focus:border-accent disabled:opacity-50"
			/>

			<p className="text-fg-3 text-xs">
				<strong>Summarize last</strong> processes messages added since memory was last
				refreshed, summarizing at most the 50 most recent pending messages (older pending messages are skipped).
				<strong>As far as possible</strong> reaches back through the last 200 messages regardless of what's already covered, and adds to what's here —
				clear or edit the text above first if you want a clean rewrite instead of an addition.
				Summarizing runs in the background and can take a moment to appear — reopen this page
				later to see the result.
			</p>

			<div className="flex gap-4 justify-end shrink-0">
				<button
					onClick={() => void summarize({ ...conversation, mode: 'since_last' })}
					disabled={isSummarizing || isLocked || pendingCount === 0}
					className="button-primary"
				>
					{isSummarizing ? 'SUMMARIZING...' : `SUMMARIZE LAST (${Math.min(pendingCount, 50)})`}
				</button>
				<button
					onClick={() => void summarize({ ...conversation, mode: 'full' })}
					disabled={isSummarizing || isLocked}
					className="button-primary"
				>
					{isSummarizing ? 'SUMMARIZING...' : 'AS FAR AS POSSIBLE'}
				</button>
				<button
					onClick={() => void save()}
					disabled={isSaving || isLocked}
					className="button-primary"
				>
					{isSaving ? 'SAVING...' : 'SAVE'}
				</button>
			</div>

			<div className="space-y-2 pt-4 border-t border-line-1">
				<span className="text-fg-3 text-[0.7rem] tracking-[0.15em] uppercase block">
					Summarization Prompt
				</span>
				<AssistantMemoryPromptEditor assistantId={conversation.assistantId} />
			</div>
		</div>
	);
}

export default function MemoryPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const { assistantId } = useOutletContext<AssistantContext>();
	const conversation = { assistantId, conversationId: Number(id) };
	const { currentData: memory, refetch, ...query } = useConversationMemoryQuery(conversation);
	const { isLoading, hasFailed } = useFreshAnswer(query);
	const isSummarizing = !isLoading && memory?.is_summarizing === true;

	// A summary can also start on its own, and still be running when the user opens this page.
	useReloadWhile(isSummarizing, refetch);

	return (
		<>
			<Header
				onBack={() => void navigate(`/assistants/${assistantId}/conversations/${id}`)}
				status={isSummarizing ? SUMMARIZING : pageStatus({ isLoading })}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Memory</span>
			</Header>

			{memory && !isLoading && !hasFailed ? (
				<MemoryForm key={id} conversation={conversation} memory={memory} />
			) : (
				<div className="flex-1 p-5">
					{hasFailed
						? <p className="text-danger text-sm">The memory couldn't be loaded. Reload the page to try again.</p>
						: <span className="text-fg-3 text-sm cursor-effect">Loading...</span>}
				</div>
			)}
		</>
	);
}

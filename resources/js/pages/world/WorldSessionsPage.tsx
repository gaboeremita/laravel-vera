import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import SavedChatList from '../../components/chat/SavedChatList.tsx';
import Header from '../../components/Header.tsx';
import RevealLog from '../../components/world/facts/RevealLog.tsx';
import QuestEventLog from '../../components/world/quests/QuestEventLog.tsx';
import useSavedChats from '../../hooks/useSavedChats.ts';
import { pageStatus } from '../../utils/pageStatus.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { worldPortraitChanged } from '../../store/portrait.ts';
import { useWorldQuery } from '../../store/world/worlds.ts';

export default function WorldSessionsPage() {
	const dispatch = useAppDispatch();
	const { worldId } = useParams() as { worldId: string };
	const navigate = useNavigate();
	const { chats: sessions, isLoading, create, rename, remove } = useSavedChats('session', Number(worldId));
	const { currentData: world } = useWorldQuery(Number(worldId));
	const portraitImageUrl = world?.portraitImageUrl || null;
	const hasSpawn = world?.hasSpawn ?? true;

	useEffect(() => {
		dispatch(worldPortraitChanged(portraitImageUrl));
		return () => { dispatch(worldPortraitChanged(null)); };
	}, [portraitImageUrl, dispatch]);

	const open = (id: number) => void navigate(`/worlds/${worldId}?session=${id}`);
	const openNew = async () => {
		const created = await create();
		if (created) open(created.id);
	};

	return (
		<>
			<Header
				hideSettings
				status={pageStatus({ isLoading })}
				counter={!isLoading ? `SESSIONS: ${sessions.length}` : null}
				onBack={() => void navigate('/worlds')}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Sessions</span>
			</Header>

			<div className="flex-1 overflow-y-auto">
				{!hasSpawn && <p className="text-warning text-xs px-4 pt-4">⚠ This world has no spawn point yet. Choose one in the world's configuration to start a session.</p>}
				<SavedChatList
					noun="session"
					chats={sessions}
					untitled="New session"
					emptyMessage="No sessions yet in this world."
					deleteMessage="This session and its conversations will be permanently erased. Are you sure?"
					canStartNew={hasSpawn}
					onSelect={open}
					onNew={openNew}
					onRename={rename}
					onDelete={remove}
				/>
				<RevealLog worldId={worldId} sessions={sessions} />
				<QuestEventLog worldId={worldId} sessions={sessions} />
			</div>
		</>
	);
}

import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import SavedChatList from '../../components/chat/SavedChatList.jsx';
import Header from '../../components/Header.jsx';
import RevealLog from '../../components/world/facts/RevealLog.jsx';
import QuestEventLog from '../../components/world/quests/QuestEventLog.jsx';
import useSavedChats, { WORLD_SESSIONS } from '../../hooks/useSavedChats.js';
import { api, readJson } from '../../utils/api.js';
import { pageStatus } from '../../utils/pageStatus.js';

export default function WorldSessionsPage() {
	const { worldId } = useParams();
	const navigate = useNavigate();
	const { addToast, setWorldPortraitUrl } = useOutletContext();
	const { chats: sessions, isLoading, create, rename, remove } = useSavedChats(WORLD_SESSIONS, worldId, addToast);
	const [hasSpawn, setHasSpawn] = useState(true);

	useEffect(() => {
		let isCurrent = true;
		const load = async () => {
			try {
				const world = await readJson(await api.get(route('worlds.show', { world: worldId })));
				if (!isCurrent) return;
				setWorldPortraitUrl(world.portraitImageUrl || null);
				setHasSpawn(world.hasSpawn);
			} catch (error) {
				if (isCurrent) addToast(error.message || 'Failed to load the world', 'error');
			}
		};
		void load();
		return () => {
			isCurrent = false;
			setWorldPortraitUrl(null);
		};
	}, [worldId, addToast, setWorldPortraitUrl]);

	const open = (id) => navigate(`/worlds/${worldId}?session=${id}`);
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
				onBack={() => navigate('/worlds')}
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
				<RevealLog worldId={worldId} sessions={sessions} addToast={addToast} />
				<QuestEventLog worldId={worldId} sessions={sessions} addToast={addToast} />
			</div>
		</>
	);
}

import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Avatar } from './CreatorResidentsTab.tsx';
import { timeAgo } from '../../../utils/timeAgo.ts';
import { KEY_PRIORITY } from '../navigation/worldKeys.ts';
import { useKeyShortcuts } from '../../../hooks/world/useWorldKeys.ts';
import { useSavedChatsQuery } from '../../../store/savedChats.ts';
import type { CreatorResident } from '../../../store/world/creator.ts';
import type { ScreenPoint } from '../../../hooks/world/useCreatorResidents.ts';
import type { ResidentPose, Zone } from '../../../types/world.ts';

const SCREEN_MARGIN = 8;

/** Moves a submenu up, and over to the left of its row, as far as it needs to stay on screen, again whenever its size changes. */
function keepSubmenuOnScreen(submenu: HTMLDivElement) {
	const place = () => {
		submenu.style.top = '';
		submenu.style.left = '';
		submenu.style.right = '';
		const rect = submenu.getBoundingClientRect();
		const overflowBottom = rect.bottom - (window.innerHeight - SCREEN_MARGIN);
		if (overflowBottom > 0) submenu.style.top = `${-Math.min(overflowBottom, rect.top - SCREEN_MARGIN)}px`;
		if (rect.right > window.innerWidth - SCREEN_MARGIN) {
			submenu.style.left = 'auto';
			submenu.style.right = '100%';
		}
	};
	const observer = new ResizeObserver(place);
	observer.observe(submenu);
	return () => observer.disconnect();
}

/** Somebody else in the region, and who they talk to when they can't be talked to. */
interface OtherResident {
	resident: Pick<CreatorResident, 'id' | 'name' | 'portraitUrl'>;
	busy: boolean;
	busyWith: string | null;
}

interface ConversationsProps {
	assistantId: number;
	sessionId: number;
	rowClass: string;
	onSwitch: (conversationId: number) => void;
}

/** The player's conversations with a resident that this session can go on with: its own, and those outside of any session. */
function Conversations({ assistantId, sessionId, rowClass, onSwitch }: ConversationsProps) {
	const { currentData: saved, isError } = useSavedChatsQuery({ kind: 'conversation', ownerId: assistantId });
	if (!saved) return <span className={`px-3 py-1.5 text-xs ${isError ? 'text-danger' : 'text-fg-3'}`}>{isError ? 'Unable to load conversations' : 'Loading…'}</span>;

	const conversations = saved.filter(({ world_session_id: ownSessionId = null }) => ownSessionId === null || ownSessionId === sessionId);
	if (conversations.length === 0) return <span className="px-3 py-1.5 text-fg-3 text-xs">No conversations yet.</span>;

	return conversations.map(({ id, title, updated_at: updatedAt, world_session_id: ownSessionId = null }) => (
		<button key={id} type="button" disabled={ownSessionId !== null} onClick={() => onSwitch(id)} className={rowClass}>
			<span className="flex-1 truncate">{title}</span>
			<span className="world-hud-label text-fg-3">{ownSessionId === null ? timeAgo(updatedAt) : 'current'}</span>
		</button>
	));
}

interface CreatorResidentMenuProps {
	resident: { name: string; assistantId: number };
	sessionId: number;
	others: OtherResident[];
	poses: ResidentPose[];
	zones: { zone: Zone; depth: number }[];
	point: ScreenPoint;
	frozen?: boolean;
	goingToTalkTo?: string | null;
	onTalkTo: (residentId: number) => void;
	onSwitchConversation: (conversationId: number) => void;
	onPose: (pose: ResidentPose) => void;
	onGoTo: (zone: Zone) => void;
	onMoveTo: () => void;
	onSendHome: () => void;
	onFreeze: (frozen: boolean) => void;
	onOpenInCreatorMenu: () => void;
	onClose: () => void;
}

/**
 * The creator's commands over the resident they clicked in the world, opened
 * at the click. "Talk to…" and "Go to…" are off while the resident is frozen. "Talk to…" lists everyone else in the region on hover;
 * "Switch conversation…" lists the player's conversations with the resident;
 * "Pose…" lists every pose they have and plays the clicked one; "Go to…"
 * lists the region's zones in nesting order and walks them to the clicked one; "Move to"
 * hands them to the cursor to be placed; "Open in Creator menu" opens the
 * Creator menu's Residents tab on them.
 */
export default function CreatorResidentMenu({ resident, sessionId, others, poses, zones, point, frozen = false, goingToTalkTo = null, onTalkTo, onSwitchConversation, onPose, onGoTo, onMoveTo, onSendHome, onFreeze, onOpenInCreatorMenu, onClose }: CreatorResidentMenuProps) {
	const [openSubmenu, setOpenSubmenu] = useState<'talk' | 'conversations' | 'poses' | 'zones' | null>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	useKeyShortcuts({ close: onClose }, { priority: KEY_PRIORITY.panel });

	useEffect(() => {
		const pointerDown = (event: PointerEvent) => {
			const isInside = event.target instanceof Node && menuRef.current?.contains(event.target);
			if (!isInside) onClose();
		};
		window.addEventListener('pointerdown', pointerDown, true);
		return () => window.removeEventListener('pointerdown', pointerDown, true);
	}, [onClose]);

	const itemClass = 'flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm transition-colors';
	const submenuClass = 'world-hud-panel hud-enter-fade absolute left-full top-0 flex max-h-[60vh] min-w-[14rem] flex-col overflow-y-auto py-1.5';
	const rowClass = `${itemClass} text-fg-2 hover:bg-accent/10 hover:text-fg-1 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent`;

	return (
		<div ref={menuRef} className="world-hud-panel hud-enter-scale fixed z-40 flex min-w-[12rem] flex-col py-1.5" style={{ left: point.x, top: point.y }}>
			<span className="world-hud-label truncate px-3 pb-1.5 text-accent">{resident.name}</span>
			<div className="relative" onMouseEnter={() => setOpenSubmenu(frozen ? null : 'talk')} onMouseLeave={() => setOpenSubmenu(null)}>
				<button type="button" disabled={frozen} className={`${itemClass} ${openSubmenu === 'talk' ? 'bg-accent/10 text-fg-1' : 'text-fg-2'} disabled:cursor-default disabled:opacity-40`} onClick={() => setOpenSubmenu('talk')}>
					<span className="flex-1">Talk to…</span>
					{frozen ? <span className="world-hud-label text-fg-3">frozen</span> : <ChevronRight size={14} className="text-fg-3" />}
				</button>
				{openSubmenu === 'talk' && (
					<div ref={keepSubmenuOnScreen} className={submenuClass}>
						{goingToTalkTo && <span className="px-3 py-1.5 text-fg-3 text-xs">Going to talk to {goingToTalkTo}…</span>}
						{others.length === 0 && <span className="px-3 py-1.5 text-fg-3 text-xs">Nobody else is in this region.</span>}
						{others.map(({ resident: other, busy, busyWith }) => (
							<button
								key={other.id}
								type="button"
								disabled={busy || goingToTalkTo !== null}
								onClick={() => { onTalkTo(other.id); onClose(); }}
								className={rowClass}
							>
								<Avatar resident={other} />
								<span className="flex-1 truncate">{other.name}</span>
								{busy && <span className="world-hud-label text-fg-3">{busyWith ? `busy with ${busyWith}` : 'busy'}</span>}
							</button>
						))}
					</div>
				)}
			</div>
			<div className="relative" onMouseEnter={() => setOpenSubmenu('conversations')} onMouseLeave={() => setOpenSubmenu(null)}>
				<button type="button" className={`${itemClass} ${openSubmenu === 'conversations' ? 'bg-accent/10 text-fg-1' : 'text-fg-2'}`} onClick={() => setOpenSubmenu('conversations')}>
					<span className="flex-1">Switch conversation…</span>
					<ChevronRight size={14} className="text-fg-3" />
				</button>
				{openSubmenu === 'conversations' && (
					<div ref={keepSubmenuOnScreen} className={submenuClass}>
						<Conversations assistantId={resident.assistantId} sessionId={sessionId} rowClass={rowClass} onSwitch={(conversationId) => { onSwitchConversation(conversationId); onClose(); }} />
					</div>
				)}
			</div>
			<div className="relative" onMouseEnter={() => setOpenSubmenu('poses')} onMouseLeave={() => setOpenSubmenu(null)}>
				<button type="button" className={`${itemClass} ${openSubmenu === 'poses' ? 'bg-accent/10 text-fg-1' : 'text-fg-2'}`} onClick={() => setOpenSubmenu('poses')}>
					<span className="flex-1">Pose…</span>
					<ChevronRight size={14} className="text-fg-3" />
				</button>
				{openSubmenu === 'poses' && (
					<div ref={keepSubmenuOnScreen} className={submenuClass}>
						{poses.length === 0 && <span className="px-3 py-1.5 text-fg-3 text-xs">No poses yet.</span>}
						{poses.map((pose) => (
							<button key={`${pose.posture}-${pose.name}`} type="button" onClick={() => { onPose(pose); onClose(); }} className={rowClass}>
								<span className="flex-1 truncate">{pose.name}</span>
								<span className="world-hud-label text-fg-3">{pose.posture}</span>
							</button>
						))}
					</div>
				)}
			</div>
			<div className="relative" onMouseEnter={() => setOpenSubmenu(frozen ? null : 'zones')} onMouseLeave={() => setOpenSubmenu(null)}>
				<button type="button" disabled={frozen} className={`${itemClass} ${openSubmenu === 'zones' ? 'bg-accent/10 text-fg-1' : 'text-fg-2'} disabled:cursor-default disabled:opacity-40`} onClick={() => setOpenSubmenu('zones')}>
					<span className="flex-1">Go to…</span>
					{frozen ? <span className="world-hud-label text-fg-3">frozen</span> : <ChevronRight size={14} className="text-fg-3" />}
				</button>
				{openSubmenu === 'zones' && (
					<div ref={keepSubmenuOnScreen} className={submenuClass}>
						{zones.length === 0 && <span className="px-3 py-1.5 text-fg-3 text-xs">This region has no zones.</span>}
						{zones.map(({ zone, depth }) => (
							<button key={zone.id} type="button" onClick={() => { onGoTo(zone); onClose(); }} className={rowClass}>
								<span className="flex-1 truncate" style={{ paddingLeft: `${depth * 0.75}rem` }}>{zone.name}</span>
							</button>
						))}
					</div>
				)}
			</div>
			<button type="button" onMouseEnter={() => setOpenSubmenu(null)} onClick={() => { onMoveTo(); onClose(); }} className={rowClass}>
				<span className="flex-1">Move to</span>
			</button>
			<button type="button" onMouseEnter={() => setOpenSubmenu(null)} onClick={() => { onSendHome(); onClose(); }} className={rowClass}>
				<span className="flex-1">Send home</span>
			</button>
			<button type="button" onMouseEnter={() => setOpenSubmenu(null)} onClick={() => { onFreeze(!frozen); onClose(); }} className={rowClass}>
				<span className="flex-1">{frozen ? 'Unfreeze' : 'Freeze'}</span>
			</button>
			<button type="button" onMouseEnter={() => setOpenSubmenu(null)} onClick={() => { onOpenInCreatorMenu(); onClose(); }} className={rowClass}>
				<span className="flex-1">Open in Creator menu</span>
			</button>
		</div>
	);
}

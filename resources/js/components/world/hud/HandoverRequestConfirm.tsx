import ItemThumb from '../inventory/ItemThumb.tsx';
import { useModalKeys } from '../../../hooks/world/useWorldKeys.ts';
import type { ExchangedItem, HandoverRequest } from '../../../types/world.ts';

interface OfferProps {
	credits: number;
	items: ExchangedItem[];
}

function Offer({ credits, items }: OfferProps) {
	return (
		<>
			{credits > 0 && (
				<div className="world-hud-panel flex min-w-28 flex-col items-center justify-center gap-1 px-4 py-3">
					<span className="world-hud-glow font-display text-2xl tabular-nums">{credits.toLocaleString()}</span>
					<span className="world-hud-label">CREDITS</span>
				</div>
			)}
			{items.map((item) => (
				<div key={item.itemId} className="world-hud-panel flex min-w-28 flex-col items-center gap-2 px-4 py-3">
					<ItemThumb item={item} size="lg" />
					<span className="text-fg-1 text-sm">{(item.quantity ?? 1) > 1 ? `${item.quantity} × ` : ''}{item.name}</span>
				</div>
			))}
		</>
	);
}

/** What the player is asked for, and what they get for it when it is a purchase. */
interface AskedHandover extends Omit<HandoverRequest, 'id'> {
	gives?: ExchangedItem[];
}

interface HandoverRequestConfirmProps {
	request: AskedHandover;
	isAnswering: boolean;
	onAccept: () => void;
	onDecline: () => void;
	label?: string;
	verb?: string;
	confirmLabel?: string;
	declineLabel?: string;
}

/**
 * Someone or something asks the player for credits or items: a character's
 * request, or what an activity costs. Nothing moves unless the player accepts.
 */
export default function HandoverRequestConfirm({ request, isAnswering, onAccept, onDecline, label = 'A REQUEST', verb = 'asks you for', confirmLabel = 'HAND OVER', declineLabel = 'DECLINE' }: HandoverRequestConfirmProps) {
	useModalKeys({ confirm: isAnswering || !request.affordable ? null : onAccept, close: isAnswering ? null : onDecline });

	return (
		<div className="world-pause-backdrop hud-enter-fade absolute inset-0 z-40 flex items-center justify-center">
			<div className="flex max-w-xl flex-col items-center px-6 text-center">
				<div className="world-hud-label hud-enter-fade flex items-center gap-3">
					<span className="h-px w-10 bg-gradient-to-r from-transparent to-accent" />
					<span>{label}</span>
					<span className="h-px w-10 bg-gradient-to-l from-transparent to-accent" />
				</div>
				<p className="hud-enter-rise mt-5 text-fg-1 text-base leading-relaxed tracking-[calc(var(--hud-label-tracking)*0.25)]">
					<span className="world-hud-glow text-accent">{request.askedBy}</span> {verb}
				</p>
				<div className="hud-enter-rise mt-4 flex flex-wrap items-stretch justify-center gap-3" style={{ animationDelay: '80ms' }}>
					<Offer credits={request.credits} items={request.items} />
				</div>
				<p className="hud-enter-rise mt-4 text-fg-2 text-sm italic" style={{ animationDelay: '120ms' }}>{request.reason}</p>
				{request.gives && request.gives.length > 0 && (
					<div className="hud-enter-rise mt-5 flex flex-col items-center gap-3" style={{ animationDelay: '160ms' }}>
						<span className="world-hud-label">YOU GET</span>
						<div className="flex flex-wrap items-stretch justify-center gap-3">
							<Offer credits={0} items={request.gives} />
						</div>
					</div>
				)}
				<span className="hud-enter-rule mt-5 hud-rule hud-rule-center w-80 origin-center hud-glow-lg" />
				{!request.affordable && <p className="hud-enter-fade mt-4 text-warning text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">YOU DON'T HAVE ALL OF THIS</p>}
				<div className="hud-enter-rise mt-6 flex items-center gap-3" style={{ animationDelay: '200ms' }}>
					<button type="button" onClick={onAccept} disabled={!request.affordable || isAnswering} className="world-hud-panel hud-primary relative flex items-center gap-3 px-5 py-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-accent cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:hover:text-fg-1">
						<span className="world-hud-key">ENTER</span>
						<span>{isAnswering ? 'HANDING OVER...' : confirmLabel}</span>
					</button>
					<button type="button" onClick={onDecline} disabled={isAnswering} className="world-hud-panel relative flex items-center gap-3 px-5 py-2 text-fg-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-fg-1 cursor-pointer disabled:opacity-40">
						<span className="world-hud-key">ESC</span>
						<span>{declineLabel}</span>
					</button>
				</div>
			</div>
		</div>
	);
}

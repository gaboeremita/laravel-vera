import type { ReactNode } from 'react';
import veraAvatar from '../../../images/vera-avatar.png';
import ElapsedTime from './ElapsedTime.tsx';

/** What the assistant is doing right now, next to the moving logo, and for how long when it has a `startedAt`. */
export default function ActivityLine({ startedAt = null, children }: { startedAt?: number | null; children: ReactNode }) {
	return (
		<span className="inline-flex items-center gap-2 align-middle text-sm">
			<span className="thinking w-4 h-4 inline-block shrink-0">
				<img src={veraAvatar} alt="" aria-hidden="true" className="w-full h-full object-contain" />
				<img src={veraAvatar} alt="" aria-hidden="true" className="depth absolute inset-0 w-full h-full object-contain" />
			</span>
			<span className="thinking-label">{children}</span>
			{startedAt !== null && <ElapsedTime startedAt={startedAt} />}
		</span>
	);
}

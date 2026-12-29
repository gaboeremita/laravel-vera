import veraAvatar from '../../../images/vera-avatar.png';

/** What the assistant is doing right now, next to the moving logo. */
export default function ActivityLine({ children }) {
	return (
		<span className="inline-flex items-center gap-2 align-middle text-sm">
			<span className="thinking w-4 h-4 inline-block shrink-0">
				<img src={veraAvatar} alt="" aria-hidden="true" className="w-full h-full object-contain" />
				<img src={veraAvatar} alt="" aria-hidden="true" className="depth absolute inset-0 w-full h-full object-contain" />
			</span>
			<span className="thinking-label">{children}</span>
		</span>
	);
}

/** `isPartial` shows a dash, for a checkbox that stands for several of which only some are checked. */
export default function CheckboxField({ label, checked, isPartial = false, onChange }) {
	return (
		<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase flex items-center gap-2 cursor-pointer w-fit">
			<input
				type="checkbox"
				ref={(input) => { if (input) input.indeterminate = isPartial; }}
				checked={!!checked}
				onChange={(event) => onChange(event.target.checked)}
				className="accent-accent"
			/>
			{label}
		</label>
	);
}

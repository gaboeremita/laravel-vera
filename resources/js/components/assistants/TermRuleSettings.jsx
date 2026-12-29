import SelectField from '../common/fields/SelectField.jsx';

const CHECKBOXES = [
	{ key: 'markTerms', label: 'Mark matched terms in my message' },
	{ key: 'swapInvariant', label: 'Swap invariant terms back exactly' },
	{ key: 'highlightMissing', label: 'Highlight missing target terms' },
];

export default function TermRuleSettings({ sections, value, onChange }) {
	const textSections = Object.entries(sections ?? {})
		.filter(([, sectionValue]) => typeof sectionValue === 'string')
		.map(([key]) => key);

	return (
		<div className="space-y-2">
			<SelectField label="Term rules section" value={value.section} onChange={(section) => onChange({ ...value, section: section || null })}>
				<option value="">— None —</option>
				{textSections.map((key) => <option key={key} value={key}>{key}</option>)}
			</SelectField>
			{CHECKBOXES.map(({ key, label }) => (
				<label key={key} className="flex items-center gap-2 text-fg-2 text-sm cursor-pointer">
					<input
						type="checkbox"
						checked={Boolean(value[key])}
						onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
						className="accent-accent"
					/>
					{label}
				</label>
			))}
		</div>
	);
}

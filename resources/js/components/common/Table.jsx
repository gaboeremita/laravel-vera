export function Table({ children }) {
	return (
		<div className="overflow-x-auto my-2">
			<table className="w-full text-sm border-collapse">{children}</table>
		</div>
	);
}

export function TableHead({ children }) {
	return <thead className="text-accent border-b border-line-2">{children}</thead>;
}

export function TableHeader({ children }) {
	return <th className="text-left px-3 py-1 text-[0.7rem] tracking-[0.1em] uppercase">{children}</th>;
}

export function TableCell({ children }) {
	return <td className="px-3 py-1 border-b border-line-1 text-fg-1">{children}</td>;
}

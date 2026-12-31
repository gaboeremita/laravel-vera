import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { pageStatus } from '../../utils/pageStatus.ts';
import Header from '../Header.tsx';

interface CardListPageProps {
	title: string;
	count: number;
	isLoading: boolean;
	addLabel: string;
	onAdd: () => void;
	children: ReactNode;
}

/** A page reached from the home page that lists cards, with a last one to add another. */
export default function CardListPage({ title, count, isLoading, addLabel, onAdd, children }: CardListPageProps) {
	const navigate = useNavigate();

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/')} status={pageStatus({ isLoading })} counter={isLoading ? null : `${title.toUpperCase()}: ${count}`}>
				<span className="text-fg-2 text-lg tracking-[0.05em]">{title}</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				{isLoading ? (
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				) : (
					<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
						{children}
						<button type="button" onClick={onAdd} className="border border-dashed border-line-1 flex items-center justify-center min-h-48 text-success text-[0.75rem] tracking-[0.1em] cursor-pointer hover:border-success/50 hover:bg-bg-1 transition-colors">
							{addLabel}
						</button>
					</div>
				)}
			</div>
		</>
	);
}

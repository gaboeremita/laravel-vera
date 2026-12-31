import { useNavigate } from 'react-router-dom';
import Header from '../components/Header.tsx';

const SECTIONS = [
	{ path: '/assistants', title: 'Assistants', description: 'Create and manage AI companions with configurable prompts, providers, and portraits.' },
	{ path: '/worlds', title: 'Worlds', description: 'Create and configure explorable 3D spaces, residents, context prompts, and room environments.' },
	{ path: '/npcs', title: 'NPCs', description: 'Manage assistant-backed NPCs with the same model, animation, prompt, and archive tools.' },
	{ path: '/conversations', title: 'Conversations', description: 'Read every conversation: your chats and the ones your assistants have with each other.' },
	{ path: '/archives', title: 'Archives', description: 'Create and manage the knowledge your assistants draw on: entries and documents.' },
	{ path: '/mcp-servers', title: 'MCP Servers', description: 'Add the MCP servers your agents can connect to for their tools.' },
];

export default function HomePage() {
	const navigate = useNavigate();

	return (
		<>
			<Header hideSettings>
				<span className="text-fg-2 text-lg tracking-[0.05em]">Home</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				<div className="mb-6">
					<h1 className="text-fg-1 text-lg font-semibold tracking-[0.02em]">Welcome to VERA</h1>
					<p className="text-fg-3 text-sm mt-1">Pick up with an assistant, step into a world, or manage the NPCs who live there.</p>
				</div>

				<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
					{SECTIONS.map(({ path, title, description }) => (
						<button key={path} type="button" onClick={() => void navigate(path)} className="border border-line-1 bg-bg-1 p-5 text-left transition-colors hover:border-accent/50">
							<p className="text-accent text-sm tracking-[0.08em] uppercase">{title}</p>
							<p className="mt-2 text-fg-3 text-xs">{description}</p>
						</button>
					))}
				</div>
			</div>
		</>
	);
}

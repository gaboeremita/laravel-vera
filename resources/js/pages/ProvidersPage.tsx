import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Header from '../components/Header.tsx';
import ProviderAccordion from '../components/ai/ProviderAccordion.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import useActiveModel from '../hooks/useActiveModel.ts';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import useProviders from '../hooks/useProviders.ts';
import { PROVIDERS_NAMES, useProvidersQuery } from '../store/providers.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { ProviderPageType } from '../components/ai/providerTypes.ts';
import type { EditedModel, EditedProvider } from '../hooks/useProviders.ts';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { SavedProvider } from '../store/providers.ts';

/** What the user is about to delete: a model, or a whole provider. */
interface DeleteTarget {
	provider: EditedProvider;
	model?: EditedModel;
}

interface ProvidersHeaderProps {
	type: ProviderPageType;
	assistantId: number;
	count?: number;
}

/** The header of the page. There is no `count` while the providers load. */
function ProvidersHeader({ type, assistantId, count }: ProvidersHeaderProps) {
	const navigate = useNavigate();

	return (
		<Header
			settingsPath={`/assistants/${assistantId}/settings`}
			menuItems={getAssistantMenuItems(assistantId)}
			status={pageStatus({ isLoading: count === undefined })}
			counter={count === undefined ? undefined : `PROVIDERS: ${count}`}
			onBack={() => void navigate(-1)}
		>
			<span className="text-fg-2 text-sm tracking-[0.05em]">{type.title}</span>
		</Header>
	);
}

interface ProvidersEditorProps {
	type: ProviderPageType;
	assistantId: number;
	saved: SavedProvider[];
}

function ProvidersEditor({ type, assistantId, saved }: ProvidersEditorProps) {
	const { providers, addProvider, updateProvider, saveProvider, deleteProvider, addModel, updateModel, saveModel, deleteModel } = useProviders(type, saved);
	const { activeModel, selectModel, selectVoice, deselectModel } = useActiveModel(type, assistantId);
	const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
	const { ModelAccordion } = type;

	const confirmDelete = ({ provider, model }: DeleteTarget) => {
		setDeleteTarget(null);
		void (model ? deleteModel(provider, model) : deleteProvider(provider));
	};

	return (
		<>
			<ProvidersHeader type={type} assistantId={assistantId} count={providers.length} />

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
				<AnimatePresence initial={false}>
					{providers.map((provider) => (
						<ProviderAccordion
							key={provider.uid}
							type={type}
							provider={provider}
							onUpdate={(changes) => updateProvider(provider, changes)}
							onSave={() => void saveProvider(provider)}
							onDelete={() => setDeleteTarget({ provider })}
							onAddModel={() => addModel(provider)}
							renderModel={(model) => (
								<ModelAccordion
									key={model.uid}
									type={type}
									provider={provider}
									model={model}
									isActive={!!model.id && model.id === activeModel.id}
									activeVoice={activeModel.voice}
									onUpdate={(changes) => updateModel(provider, model, changes)}
									onSave={() => void saveModel(provider, model)}
									onDelete={() => setDeleteTarget({ provider, model })}
									onSelect={() => { if (model.id) void selectModel(model.id); }}
									onSelectVoice={(voice) => { if (model.id) void selectVoice(model.id, voice); }}
									onDeselect={() => void deselectModel()}
								/>
							)}
						/>
					))}
				</AnimatePresence>

				{providers.length === 0 && (
					<div className="text-fg-3 text-sm text-center py-8">
						No {PROVIDERS_NAMES[type.providerRoute]} configured.
					</div>
				)}
			</div>

			<div className="px-5 py-3 border-t border-line-1 shrink-0">
				<button
					type="button"
					onClick={addProvider}
					className="w-full text-[0.75rem] tracking-[0.1em] py-3 transition-colors border border-dashed border-line-1 text-success cursor-pointer hover:border-success/50 hover:bg-bg-1"
				>
					+ ADD PROVIDER
				</button>
			</div>

			{deleteTarget && (
				<DeleteConfirmation
					title={deleteTarget.model ? 'Delete model' : 'Delete provider'}
					message={deleteTarget.model
						? `Delete model "${deleteTarget.model.name || 'Untitled'}"?`
						: `Delete provider "${deleteTarget.provider.name || 'Untitled'}"? This will also delete all its models.`}
					onConfirm={() => confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}

/** The providers and models of one of PROVIDER_TYPES, and which model the assistant uses. */
export default function ProvidersPage({ type }: { type: ProviderPageType }) {
	const { assistantId } = useOutletContext<AssistantContext>();
	const providers = useProvidersQuery(type.providerRoute);
	const { isLoading: areProvidersLoading } = useFreshAnswer(providers);
	const { isLoading: isActiveModelLoading } = useActiveModel(type, assistantId);

	if (!areProvidersLoading && !isActiveModelLoading) return <ProvidersEditor type={type} assistantId={assistantId} saved={providers.data ?? []} />;

	return (
		<>
			<ProvidersHeader type={type} assistantId={assistantId} />
			<div className="flex-1 p-5">
				<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
			</div>
		</>
	);
}

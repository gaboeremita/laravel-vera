import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Header from '../components/Header.jsx';
import ProviderAccordion from '../components/ai/ProviderAccordion.jsx';
import ConfirmationModal from '../components/common/ConfirmationModal.jsx';
import useActiveModel from '../hooks/useActiveModel.js';
import useProviders from '../hooks/useProviders.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';

/**
 * The providers and models of one type, and which model the assistant uses.
 *
 * @param {object} type - one of PROVIDER_TYPES
 */
export default function ProvidersPage({ type }) {
	const navigate = useNavigate();
	const { addToast, assistantId } = useOutletContext();
	const {
		providers,
		isLoading: areProvidersLoading,
		addProvider,
		updateProvider,
		saveProvider,
		deleteProvider,
		addModel,
		updateModel,
		saveModel,
		deleteModel,
	} = useProviders(type, addToast);
	const { activeModel, isLoading: isActiveModelLoading, selectModel, selectVoice, deselectModel } = useActiveModel(type, assistantId, addToast);
	const [deleteTarget, setDeleteTarget] = useState(null);

	const isLoading = areProvidersLoading || isActiveModelLoading;
	const { ModelAccordion } = type;

	const confirmDelete = (choice) => {
		const { provider, model } = deleteTarget;
		setDeleteTarget(null);
		if (choice !== 'confirm') return;
		void (model ? deleteModel(provider, model) : deleteProvider(provider));
	};

	return (
		<>
			<Header
				settingsPath={`/assistants/${assistantId}/settings`}
				menuItems={getAssistantMenuItems(assistantId)}
				status={isLoading
					? { label: 'LOADING', color: 'text-warning', dot: '●', blink: true }
					: { label: 'WAITING', color: 'text-info', dot: '●', blink: false }}
				counter={isLoading ? undefined : `PROVIDERS: ${providers.length}`}
				onBack={() => navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">{type.title}</span>
			</Header>

			{isLoading ? (
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			) : (
				<>
					<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
						<AnimatePresence initial={false}>
							{providers.map((provider) => (
								<ProviderAccordion
									key={provider.uid}
									type={type}
									provider={provider}
									onUpdate={(changes) => updateProvider(provider, changes)}
									onSave={() => saveProvider(provider)}
									onDelete={() => setDeleteTarget({ provider })}
									onAddModel={() => addModel(provider)}
									addToast={addToast}
									renderModel={(model) => (
										<ModelAccordion
											key={model.uid}
											type={type}
											provider={provider}
											model={model}
											isActive={!!model.id && model.id === activeModel.id}
											activeVoice={activeModel.voice}
											onUpdate={(changes) => updateModel(provider, model, changes)}
											onSave={() => saveModel(provider, model)}
											onDelete={() => setDeleteTarget({ provider, model })}
											onSelect={() => selectModel(model.id)}
											onSelectVoice={(voice) => selectVoice(model.id, voice)}
											onDeselect={deselectModel}
											addToast={addToast}
										/>
									)}
								/>
							))}
						</AnimatePresence>

						{providers.length === 0 && (
							<div className="text-fg-3 text-sm text-center py-8">
								No {type.providersName} configured.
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
				</>
			)}

			{deleteTarget && (
				<ConfirmationModal
					title={deleteTarget.model ? 'Delete model' : 'Delete provider'}
					message={deleteTarget.model
						? `Delete model "${deleteTarget.model.name || 'Untitled'}"?`
						: `Delete provider "${deleteTarget.provider.name || 'Untitled'}"? This will also delete all its models.`}
					options={[
						{ label: 'DELETE', value: 'confirm', destructive: true },
						{ label: 'CANCEL', value: 'cancel', cancel: true },
					]}
					onSelect={confirmDelete}
				/>
			)}
		</>
	);
}

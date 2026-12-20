import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import SelectField from '../components/common/fields/SelectField.jsx';
import Header from '../components/Header.jsx';
import DiscordServerAccordion from '../components/discord/DiscordServerAccordion.jsx';
import DiscordDmAccordion from '../components/discord/DiscordDmAccordion.jsx';
import useDiscordSettings from '../hooks/useDiscordSettings.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { pageStatus } from '../utils/pageStatus.js';

export default function DiscordPage() {
	const navigate = useNavigate();
	const { addToast, assistantId } = useOutletContext();
	const [collapsedServers, setCollapsedServers] = useState({});
	const [collapsedDms, setCollapsedDms] = useState({});

	const { guilds, dms, isLoading, discoveryError, setChannelTrigger, voiceResponseMode, updateVoiceResponseMode } = useDiscordSettings(addToast, assistantId);

	return (
		<>
			<Header
				settingsPath={`/assistants/${assistantId}/settings`}
				menuItems={getAssistantMenuItems(assistantId)}
				status={pageStatus({ isLoading })}
				counter={isLoading ? null : `SERVERS: ${guilds.length}`}
				onBack={() => navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Discord</span>
			</Header>

			{isLoading ? (
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			) : (
				<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
					<div className="border border-line-1 p-4">
						<SelectField label="Voice Response Mode" value={voiceResponseMode} onChange={updateVoiceResponseMode}>
							<option value="both">BOTH (Text + Voice)</option>
							<option value="voiceOnly">VOICE ONLY</option>
							<option value="textOnly">TEXT ONLY</option>
						</SelectField>
						<p className="text-fg-3 text-[0.65rem] mt-1">
							Controls how Vera replies when you send a voice message on Discord
						</p>
					</div>

					<AnimatePresence initial={false}>
						{guilds.map((guild) => (
							<DiscordServerAccordion
								key={guild.id}
								guild={guild}
								collapsed={collapsedServers[guild.id] ?? true}
								onToggle={() =>
									setCollapsedServers((prev) => ({ ...prev, [guild.id]: !(prev[guild.id] ?? true) }))
								}
								onTriggerModeChange={setChannelTrigger}
								assistantId={assistantId}
								addToast={addToast}
							/>
						))}
					</AnimatePresence>

					{guilds.length === 0 && (
						<div className="text-fg-3 text-sm text-center py-8">
							{discoveryError ?? 'No Discord servers found for this assistant.'}
						</div>
					)}

					{dms.length > 0 && (
						<>
							<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase block pt-2">
								Direct Messages ({dms.length})
							</span>
							<AnimatePresence initial={false}>
								{dms.map((dm) => (
									<DiscordDmAccordion
										key={dm.id}
										dm={dm}
										collapsed={collapsedDms[dm.id] ?? true}
										onToggle={() =>
											setCollapsedDms((prev) => ({ ...prev, [dm.id]: !(prev[dm.id] ?? true) }))
										}
										assistantId={assistantId}
										addToast={addToast}
									/>
								))}
							</AnimatePresence>
						</>
					)}
				</div>
			)}
		</>
	);
}

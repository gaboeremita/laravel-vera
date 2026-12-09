import { useState, useRef, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, validationMessages } from '../utils/api.js';
import Header from '../components/Header.jsx';
import PromptEditor from '../components/prompts/PromptEditor.jsx';
import EmotionGrid from '../components/assistants/EmotionGrid.jsx';
import PosturePoseSections from '../components/assistants/PosturePoseSections.jsx';
import ModelVoiceFields from '../components/ai/ModelVoiceFields.jsx';
import TermRuleSettings from '../components/assistants/TermRuleSettings.jsx';
import SentimentsEditor from '../components/assistants/SentimentsEditor.jsx';
import { toSentimentPayload } from '../utils/sentiments.js';
import { carriesClips, modelExtension } from '../utils/assistantBody.js';
import useLocalPrompt from '../hooks/useLocalPrompt.js';

export default function CreateAssistantPage({ kind = 'assistant' }) {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const isNpc = kind === 'world_npc';
	const collectionPath = isNpc ? '/npcs' : '/assistants';

	const [name, setName] = useState('');
	const [slug, setSlug] = useState('');
	const [description, setDescription] = useState('');
	const [openingMessage, setOpeningMessage] = useState('');
	const [isSaving, setIsSaving] = useState(false);

	// Default image — dedicated upload
	const [defaultImage, setDefaultImage] = useState(null);
	const [defaultPreview, setDefaultPreview] = useState(null);
	const defaultImageRef = useRef(null);

	// Staged emotions — local File objects, not yet uploaded
	const [stagedEmotions, setStagedEmotions] = useState([]);
	const [stagedRestrictedEmotions, setStagedRestrictedEmotions] = useState([]);

	// Staged poses (avatar3d mode) — blendshapes and/or a pending animation file, not yet uploaded
	const [stagedPoses, setStagedPoses] = useState([]);
	const stagedPoseFilesRef = useRef({});

	// Archive
	const [archives, setArchives] = useState([]);
	const [selectedArchiveId, setSelectedArchiveId] = useState('');
	const [modelVoice, setModelVoice] = useState({ aiModelId: null, imageGenModelId: null, ttsModelId: null, ttsVoice: null });

	// Agent mode
	const [assistantMode, setAssistantMode] = useState('assistant');

	// Portrait type
	const [portraitType, setPortraitType] = useState(isNpc ? 'avatar3d' : 'image');
	const [pendingVrmFile, setPendingVrmFile] = useState(null);
	const [body, setBody] = useState('humanoid');
	const bodyCarriesClips = carriesClips(body);

	useEffect(() => {
		api.get(route('archives.index'))
			.then((res) => res.json())
			.then(setArchives)
			.catch(() => {});
	}, []);

	// Prompt input mode
	const [promptMode, setPromptMode] = useState('manual');
	const [promptJson, setPromptJson] = useState('');
	const [promptJsonError, setPromptJsonError] = useState(null);
	const [termRules, setTermRules] = useState({ section: null, markTerms: false, swapInvariant: false, highlightMissing: false });
	const [sentimentDefinitions, setSentimentDefinitions] = useState([]);

	// Prompt tree — local state, no API
	const prompt = useLocalPrompt();
	const promptSectionsForTermRules = promptMode === 'json' ? parsedPromptJson(promptJson) : prompt.sections;

	const handleDefaultImage = (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		if (defaultPreview) URL.revokeObjectURL(defaultPreview);
		setDefaultImage(file);
		setDefaultPreview(URL.createObjectURL(file));
	};

	const handleAddEmotion = (emotionName, file) => {
		const preview = URL.createObjectURL(file);
		setStagedEmotions((prev) => [...prev, { name: emotionName, file, preview }]);
	};

	const handleDeleteEmotion = (emotion) => {
		setStagedEmotions((prev) => prev.filter((e) => e !== emotion));
		if (emotion.preview) URL.revokeObjectURL(emotion.preview);
	};

	const handleReplaceImage = (emotion, file) => {
		const preview = URL.createObjectURL(file);
		setStagedEmotions((prev) =>
			prev.map((e) => {
				if (e !== emotion) return e;
				if (e.preview) URL.revokeObjectURL(e.preview);
				return { ...e, file, preview };
			})
		);
	};

	const handleAddRestrictedEmotion = (emotionName, file) => {
		const preview = URL.createObjectURL(file);
		setStagedRestrictedEmotions((prev) => [...prev, { name: emotionName, file, preview }]);
	};

	const handleDeleteRestrictedEmotion = (emotion) => {
		setStagedRestrictedEmotions((prev) => prev.filter((e) => e !== emotion));
		if (emotion.preview) URL.revokeObjectURL(emotion.preview);
	};

	const handleReplaceRestrictedImage = (emotion, file) => {
		const preview = URL.createObjectURL(file);
		setStagedRestrictedEmotions((prev) =>
			prev.map((e) => {
				if (e !== emotion) return e;
				if (e.preview) URL.revokeObjectURL(e.preview);
				return { ...e, file, preview };
			})
		);
	};

	const isDefaultPoseFor = (posture) => (pose) => pose.name === 'default' && pose.posture === posture;

	const handleAddPose = (poseName, blendshapes, file, posture = 'standing', restricted = false, hold = false) => {
		if (stagedPoses.some((p) => p.name === poseName && p.posture === posture)) {
			addToast(`A ${posture} pose named "${poseName}" already exists`, 'error');
			return;
		}
		const localId = crypto.randomUUID();
		if (file) {
			stagedPoseFilesRef.current[localId] = file;
		}
		setStagedPoses((prev) => [
			...prev,
			{
				id: localId,
				name: poseName,
				posture,
				restricted,
				hold,
				vrm_blendshapes: blendshapes,
				animation_url: file ? URL.createObjectURL(file) : null,
				animation_original_name: file ? file.name : null,
			},
		]);
	};

	const handleDeletePose = (pose) => {
		setStagedPoses((prev) => prev.filter((p) => p.id !== pose.id));
		if (pose.animation_url) URL.revokeObjectURL(pose.animation_url);
		delete stagedPoseFilesRef.current[pose.id];
	};

	const handleUpdatePose = (pose, name, blendshapes, posture = pose.posture, hold = !!pose.hold) => {
		if (stagedPoses.some((p) => p.id !== pose.id && p.name === name && p.posture === posture)) {
			addToast(`A ${posture} pose named "${name}" already exists`, 'error');
			return;
		}
		setStagedPoses((prev) => prev.map((p) => (p.id === pose.id ? { ...p, name, posture, hold, vrm_blendshapes: blendshapes } : p)));
	};

	const handleUploadPoseAnimation = (pose, file) => {
		stagedPoseFilesRef.current[pose.id] = file;
		const preview = URL.createObjectURL(file);
		setStagedPoses((prev) => prev.map((p) => (p.id === pose.id ? { ...p, animation_url: preview, animation_original_name: file.name } : p)));
	};

	const handleDeletePoseAnimation = (pose) => {
		delete stagedPoseFilesRef.current[pose.id];
		if (pose.animation_url) URL.revokeObjectURL(pose.animation_url);
		setStagedPoses((prev) => prev.map((p) => (p.id === pose.id ? { ...p, animation_url: null } : p)));
	};

	/* ── Default pose (staged like any other pose, but name-locked and never shown in the general list) ── */

	const handleUpdateDefaultPoseBlendshapes = (blendshapes, posture) => {
		setStagedPoses((prev) => {
			if (prev.some(isDefaultPoseFor(posture))) {
				return prev.map((p) => (isDefaultPoseFor(posture)(p) ? { ...p, vrm_blendshapes: blendshapes } : p));
			}
			return [...prev, { id: crypto.randomUUID(), name: 'default', posture, vrm_blendshapes: blendshapes, animation_url: null, animation_original_name: null }];
		});
	};

	const handleUploadDefaultPoseAnimation = (file, posture) => {
		const preview = URL.createObjectURL(file);
		setStagedPoses((prev) => {
			const existing = prev.find(isDefaultPoseFor(posture));
			const localId = existing?.id ?? crypto.randomUUID();
			stagedPoseFilesRef.current[localId] = file;
			if (existing) {
				return prev.map((p) => (isDefaultPoseFor(posture)(p) ? { ...p, animation_url: preview, animation_original_name: file.name } : p));
			}
			return [...prev, { id: localId, name: 'default', posture, vrm_blendshapes: null, animation_url: preview, animation_original_name: file.name }];
		});
	};

	const handleDeleteDefaultPoseAnimation = (posture) => {
		setStagedPoses((prev) => {
			const existing = prev.find(isDefaultPoseFor(posture));
			if (existing) {
				delete stagedPoseFilesRef.current[existing.id];
				if (existing.animation_url) URL.revokeObjectURL(existing.animation_url);
			}
			return prev.map((p) => (isDefaultPoseFor(posture)(p) ? { ...p, animation_url: null, animation_original_name: null } : p));
		});
	};

	const handleSubmit = async () => {
		if (!name.trim() || (!isNpc && !slug.trim())) {
			addToast(isNpc ? 'Name is required' : 'Name and slug are required', 'error');
			return;
		}

		if (isNpc && !pendingVrmFile) {
			addToast('NPCs require a 3D avatar file', 'error');
			return;
		}

		if (portraitType === 'image' && !defaultImage) {
			addToast('A default image is required', 'error');
			return;
		}

		setIsSaving(true);

		try {
			const formData = new FormData();
			formData.append('name', name.trim());
			if (!isNpc) formData.append('slug', slug.trim());
			formData.append('description', description.trim());
			formData.append('opening_message', openingMessage.trim());
			formData.append('mode', isNpc ? 'assistant' : assistantMode);
			formData.append('portrait_type', portraitType);
			if (isNpc) {
				formData.append('body', body);
				formData.append('vrm', pendingVrmFile);
			}

			if (promptMode === 'json') {
				try {
					const parsed = JSON.parse(promptJson);
					formData.append('prompt', JSON.stringify(parsed));
				} catch {
					addToast('Prompt JSON is not valid', 'error');
					setIsSaving(false);
					return;
				}
			} else if (prompt.sections) {
				formData.append('prompt', JSON.stringify(prompt.sections));
			}

			if (selectedArchiveId) {
				formData.append('archive_id', selectedArchiveId);
			}

			if (!isNpc) {
				formData.append('agent_config', JSON.stringify({ termRules }));
				formData.append('sentimentDefinitions', JSON.stringify(toSentimentPayload(sentimentDefinitions)));
			}

			if (portraitType === 'image') {
				formData.append('emotions[0][name]', 'default');
				formData.append('emotions[0][image]', defaultImage);

				stagedEmotions.forEach((emotion, i) => {
					formData.append(`emotions[${i + 1}][name]`, emotion.name);
					formData.append(`emotions[${i + 1}][image]`, emotion.file);
				});

				stagedRestrictedEmotions.forEach((emotion, i) => {
					formData.append(`restricted_emotions[${i}][name]`, emotion.name);
					formData.append(`restricted_emotions[${i}][image]`, emotion.file);
				});
			} else if (!bodyCarriesClips) {
				stagedPoses.forEach((pose, i) => {
					formData.append(`poses[${i}][name]`, pose.name);
					formData.append(`poses[${i}][posture]`, pose.posture);
					formData.append(`poses[${i}][restricted]`, pose.restricted ? '1' : '0');
					formData.append(`poses[${i}][hold]`, pose.hold ? '1' : '0');
					(pose.vrm_blendshapes || []).forEach((b, j) => {
						formData.append(`poses[${i}][vrm_blendshapes][${j}][expression]`, b.expression);
						formData.append(`poses[${i}][vrm_blendshapes][${j}][weight]`, b.weight);
					});
					const pendingFile = stagedPoseFilesRef.current[pose.id];
					if (pendingFile) {
						formData.append(`poses[${i}][animation]`, pendingFile);
					}
				});
			}

			const res = await api.postForm(route(isNpc ? 'npcs.store' : 'assistants.store'), formData);

			if (!res.ok) {
				const error = await res.json().catch(() => ({}));
				throw new Error(validationMessages(error) || 'Failed to create assistant');
			}

			const created = await res.json();

			if (!isNpc && portraitType === 'avatar3d' && pendingVrmFile && created.id) {
				const vrmForm = new FormData();
				vrmForm.append('vrm', pendingVrmFile);
				const vrmRes = await api.postForm(route('assistants.vrm.store', { id: created.id }), vrmForm);
				if (!vrmRes.ok) {
					const vrmError = await vrmRes.json().catch(() => ({}));
					addToast(vrmError.message || `${isNpc ? 'NPC' : 'Assistant'} created, but the VRM upload failed`, 'error');
					navigate(collectionPath);
					return;
				}
			}

			if (isNpc && created.id) {
				const settingsRequests = [
					modelVoice.aiModelId && ['settings.selectModel', { ai_model_id: modelVoice.aiModelId }, 'LLM model'],
					modelVoice.imageGenModelId && ['settings.selectImageGenModel', { image_gen_model_id: modelVoice.imageGenModelId }, 'image model'],
					modelVoice.ttsModelId && ['settings.selectVoiceModel', { tts_model_id: modelVoice.ttsModelId }, 'voice model'],
					modelVoice.ttsVoice && ['settings.updateVoice', { tts_voice: modelVoice.ttsVoice }, 'voice'],
				].filter(Boolean);
				for (const [routeName, payload, label] of settingsRequests) {
					const settingsRes = await api.put(route(routeName, { assistant: created.id }), payload);
					if (!settingsRes.ok) {
						const settingsError = await settingsRes.json().catch(() => ({}));
						addToast(`NPC created, but its ${label} could not be saved (${settingsError.message || `HTTP ${settingsRes.status}`}); set it on the edit screen`, 'error');
					}
				}
			}

			addToast(`${isNpc ? 'NPC' : 'Assistant'} created`, 'success');
			navigate(collectionPath);
		} catch (e) {
			addToast(e.message || `Failed to create ${isNpc ? 'NPC' : 'assistant'}`, 'error');
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<>
			<Header
				status={{
					label: isSaving ? 'SAVING' : 'WAITING',
					color: isSaving ? 'text-warning' : 'text-info',
					dot: '●',
					blink: isSaving,
				}}
				onBack={() => navigate(collectionPath)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">New {isNpc ? 'NPC' : 'Assistant'}</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-6">
				{/* Basic fields */}
				<div className="space-y-4">
					<div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Name
						</label>
						<input
							type="text"
							value={name}
							onChange={(e) => setName(e.target.value)}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
							placeholder="e.g. VERA"
						/>
					</div>

					{!isNpc && <div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Slug
						</label>
						<input
							type="text"
							value={slug}
							onChange={(e) => setSlug(e.target.value)}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
							placeholder="e.g. vera"
						/>
					</div>}

					<div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Description
						</label>
						<textarea
							value={description}
							onChange={(e) => setDescription(e.target.value)}
							rows={3}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors resize-none"
							placeholder="A short description of this assistant"
						/>
					</div>

					{!isNpc && <div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Opening Message
						</label>
						<textarea
							value={openingMessage}
							onChange={(e) => setOpeningMessage(e.target.value)}
							rows={3}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors resize-none"
							placeholder="First message when a new conversation starts"
						/>
					</div>}

					<div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Archive
						</label>
						<select
							value={selectedArchiveId}
							onChange={(e) => setSelectedArchiveId(e.target.value)}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
						>
							<option value="">— None —</option>
							{archives.map((a) => (
								<option key={a.id} value={a.id}>{a.name}</option>
							))}
						</select>
					</div>

					{isNpc && <div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Body
						</label>
						<select
							value={body}
							onChange={(e) => { setBody(e.target.value); setPendingVrmFile(null); }}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
						>
							<option value="humanoid">Person</option>
							<option value="quadruped">Four-legged animal</option>
						</select>
					</div>}

					{isNpc && <ModelVoiceFields value={modelVoice} onChange={(changes) => setModelVoice((current) => ({ ...current, ...changes }))} addToast={addToast} />}

					{!isNpc && <div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Mode
						</label>
						<select
							value={assistantMode}
							onChange={(e) => setAssistantMode(e.target.value)}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
						>
							<option value="assistant">Assistant</option>
							<option value="agent">Agent</option>
						</select>
					</div>}

					{!isNpc && <TermRuleSettings sections={promptSectionsForTermRules} value={termRules} onChange={setTermRules} />}

					{!isNpc && (
						<div className="space-y-2">
							<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
								Sentiments
							</label>
							<SentimentsEditor value={sentimentDefinitions} onChange={setSentimentDefinitions} hint="How the assistant feels about you outside any world, each from -10 to 10 per conversation, starting at 0." />
						</div>
					)}

					{!isNpc && <div>
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block mb-1">
							Portrait Type
						</label>
						<select
							value={portraitType}
							onChange={(e) => setPortraitType(e.target.value)}
							className="w-full bg-bg-1 border border-line-1 text-accent text-sm px-3 py-2 outline-none focus:border-accent/50 transition-colors"
						>
							<option value="image">Image</option>
							<option value="avatar3d">3D Avatar</option>
						</select>
					</div>}

					{portraitType === 'avatar3d' && (
						<div className="space-y-1">
							<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">
								{modelExtension(body).toUpperCase()} File {isNpc ? <span className="text-danger">*</span> : <span className="text-fg-3 normal-case">(optional, can upload later)</span>}
							</label>
							<input
								type="file"
								key={body}
								accept={`.${modelExtension(body)}`}
								onChange={(e) => setPendingVrmFile(e.target.files?.[0] ?? null)}
								className="w-full text-sm text-accent file:mr-3 file:border file:border-line-1 file:bg-bg-1 file:text-fg-3 file:text-[0.65rem] file:tracking-[0.1em] file:px-3 file:py-1 file:cursor-pointer"
							/>
							{pendingVrmFile && (
								<span className="text-fg-3 text-[0.65rem]">{pendingVrmFile.name}</span>
							)}
						</div>
					)}
				</div>

				{portraitType === 'image' && (
					<>
						{/* Divider */}
						<div className="border-t border-line-1" />

						{/* Default image */}
						<div className="space-y-2">
							<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase block">
								Default Image <span className="text-danger">*</span>
							</label>
							<div
								onClick={() => defaultImageRef.current?.click()}
								className="w-32 h-32 border border-dashed border-line-1 flex items-center justify-center cursor-pointer hover:border-accent/50 transition-colors overflow-hidden"
							>
								{defaultPreview ? (
									<img src={defaultPreview} alt="Default" className="w-full h-full object-cover object-top" />
								) : (
									<span className="text-fg-3 text-[0.65rem] tracking-[0.1em] text-center px-2">
										CLICK TO SELECT
									</span>
								)}
							</div>
							<input
								ref={defaultImageRef}
								type="file"
								accept="image/*"
								onChange={handleDefaultImage}
								className="hidden"
							/>
						</div>

						{/* Emotions */}
						<EmotionGrid
							emotions={stagedEmotions}
							onAdd={handleAddEmotion}
							onDelete={handleDeleteEmotion}
							onUpdateImage={handleReplaceImage}
						/>

						{/* Restricted Emotions */}
						<EmotionGrid
							label="Restricted Emotions"
							emotions={stagedRestrictedEmotions}
							onAdd={handleAddRestrictedEmotion}
							onDelete={handleDeleteRestrictedEmotion}
							onUpdateImage={handleReplaceRestrictedImage}
						/>
					</>
				)}

				{portraitType === 'avatar3d' && (
					<>
						{/* Divider */}
						<div className="border-t border-line-1" />

						{bodyCarriesClips ? (
							<p className="text-fg-3 text-xs">Its poses are the animation clips in its model file, one per clip, named after the clip.</p>
						) : <PosturePoseSections
							poses={stagedPoses}
							onAdd={handleAddPose}
							onDelete={handleDeletePose}
							onUpdatePose={handleUpdatePose}
							onUploadAnimation={handleUploadPoseAnimation}
							onDeleteAnimation={handleDeletePoseAnimation}
							onUpdateDefaultBlendshapes={handleUpdateDefaultPoseBlendshapes}
							onUploadDefaultAnimation={handleUploadDefaultPoseAnimation}
							onDeleteDefaultAnimation={handleDeleteDefaultPoseAnimation}
						/>}
					</>
				)}

				{/* Divider */}
				<div className="border-t border-line-1" />

				{/* Prompt */}
				<div>
					<div className="flex items-center justify-between mb-3">
						<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">
							Prompt
						</label>
						<div className="flex gap-1">
							{['manual', 'json'].map((mode) => (
								<button
									key={mode}
									onClick={() => setPromptMode(mode)}
									className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border transition-colors cursor-pointer ${
										promptMode === mode
											? 'border-accent text-accent bg-accent/10'
											: 'border-line-1 text-fg-3 hover:border-fg-3'
									}`}
								>
									{mode === 'manual' ? 'Manual' : 'Paste JSON'}
								</button>
							))}
						</div>
					</div>

					{promptMode === 'manual' ? (
						<PromptEditor {...prompt} />
					) : (
						<div>
							<textarea
								value={promptJson}
								onChange={(e) => {
									setPromptJson(e.target.value);
									try {
										JSON.parse(e.target.value);
										setPromptJsonError(null);
									} catch {
										setPromptJsonError('Invalid JSON');
									}
								}}
								rows={12}
								className={`w-full bg-bg-1 border text-accent text-sm px-3 py-2 outline-none transition-colors resize-y font-mono ${
									promptJsonError ? 'border-danger' : 'border-line-1 focus:border-accent/50'
								}`}
								placeholder='[{"role": "system", "content": "..."}]'
							/>
							{promptJsonError && (
								<p className="text-danger text-[0.65rem] mt-1">{promptJsonError}</p>
							)}
						</div>
					)}
				</div>

				{/* Submit */}
				<div className="flex justify-end pt-2 pb-4">
					<button
						onClick={handleSubmit}
						disabled={isSaving}
						className={`text-[0.75rem] tracking-[0.1em] px-6 py-2 transition-colors ${
							isSaving
								? 'bg-bg-3 text-fg-3 cursor-default'
								: 'button-success cursor-pointer'
						}`}
					>
						{isSaving ? 'CREATING...' : `CREATE ${isNpc ? 'NPC' : 'ASSISTANT'}`}
					</button>
				</div>
			</div>
		</>
	);
}

function parsedPromptJson(promptJson) {
	try {
		return JSON.parse(promptJson);
	} catch {
		return null;
	}
}

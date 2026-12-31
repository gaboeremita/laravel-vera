import { useState, useEffect, useCallback } from 'react';
import { Outlet, Navigate, useNavigate } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import { useEmotions } from '../hooks/useEmotions.ts';
import { useToast } from '../hooks/useToast.ts';
import useBackgroundNotices from '../hooks/useBackgroundNotices.ts';
import Portrait from '../components/assistants/Portrait.tsx';
import Scanlines from '../components/Scanlines.tsx';
import BootSequence from '../components/BootSequence.tsx';
import ToastContainer from '../components/ToastContainer.tsx';
import type { AddToast } from '../hooks/useToast.ts';
import type { PortraitType } from '../types/assistants.ts';

/** A pose the portrait strikes. A new `triggerId` strikes the same one again. */
interface StruckPose {
	name: string;
	triggerId: number;
}

/** What every page behind the login gets from the layout around it. */
export interface LayoutContext {
	currentEmotion: string;
	setCurrentEmotion: (emotion: string) => void;
	currentPose: StruckPose | null;
	setCurrentPose: (pose: StruckPose | null) => void;
	setLoopingPose: (poseName: string | null) => void;
	emotionNames: string[];
	poseNames: string[];
	portraitType: PortraitType;
	fetchEmotions: (assistantId: number | string) => Promise<void>;
	addToast: AddToast;
	activeAssistantId: number | null;
	setActiveAssistantId: (assistantId: number | null) => void;
	setActiveConversationId: (conversationId: number | null) => void;
	setHidePortrait: (isHidden: boolean) => void;
	setWorldPortraitUrl: (portraitUrl: string | null) => void;
}

export default function AuthenticatedLayout() {
	const navigate = useNavigate();
	const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
	const [userId, setUserId] = useState<number | null>(null);
	const [booted, setBooted] = useState(() => {
		return sessionStorage.getItem('vera-booted') === 'true';
	});
	const [currentEmotion, setCurrentEmotion] = useState('default');
	const [currentPose, setCurrentPose] = useState<StruckPose | null>(null);
	const [loopingPose, setLoopingPose] = useState<string | null>(null);
	const [activeAssistantId, setActiveAssistantId] = useState<number | null>(null);
	const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
	const [hidePortrait, setHidePortrait] = useState(false);
	const [worldPortraitUrl, setWorldPortraitUrl] = useState<string | null>(null);

	const { toasts, addToast, removeToast } = useToast();
	const { emotionNames, poses, fetchEmotions, getImageUrl, getVideoUrl, getVrmBlendshapes, getPoseBlendshapes, getPoseAnimationUrl, portraitType, vrmUrl, hovers, shimmers } = useEmotions(addToast);
	useBackgroundNotices(userId, addToast, navigate);

	useEffect(() => {
		api.get(route('user.show'))
			.then(async (res) => {
				if (res.ok) {
					const user = await readJson<{ id: number }>(res);
					setUserId(user.id);
					setAuthState('authenticated');
				} else {
					setAuthState('unauthenticated');
				}
			})
			.catch((error: unknown) => {
				console.error('Failed to check whether the user is logged in', error);
				setAuthState('unauthenticated');
			});
	}, []);

	const bootComplete = useCallback(() => {
		setBooted(true);
		sessionStorage.setItem('vera-booted', 'true');
	}, []);

	if (authState === 'checking') return null;
	if (authState === 'unauthenticated') return <Navigate to="/login" replace />;

	const poseNames = poses.map((p) => p.name);
	const context: LayoutContext = {
		currentEmotion,
		setCurrentEmotion,
		currentPose,
		setCurrentPose,
		setLoopingPose,
		emotionNames,
		poseNames,
		portraitType,
		fetchEmotions,
		addToast,
		activeAssistantId,
		setActiveAssistantId,
		setActiveConversationId,
		setHidePortrait,
		setWorldPortraitUrl,
	};
	const restingPose = loopingPose !== null && poseNames.includes(loopingPose) ? loopingPose : 'default';

	return (
		<div className="w-full h-screen bg-bg-0  flex relative overflow-hidden">
			<Scanlines />
			<div className="absolute inset-0 pointer-events-none z-[11] viewport-ambient" />

			{!hidePortrait && (
				<div className="w-[35%] min-w-50 max-w-400 shrink-0 border-r border-line-1 relative z-5">
					<Portrait
						emotion={currentEmotion}
						authenticated={true}
						hasAssistant={!!activeAssistantId}
						getImageUrl={getImageUrl}
						getVideoUrl={getVideoUrl}
						getVrmBlendshapes={getVrmBlendshapes}
						poseBlendshapes={currentPose ? getPoseBlendshapes(currentPose.name) : []}
						poseAnimationUrl={currentPose ? getPoseAnimationUrl(currentPose.name) : null}
						poseTriggerId={currentPose?.triggerId ?? null}
						poseName={currentPose?.name ?? null}
						defaultPoseBlendshapes={getPoseBlendshapes(restingPose)}
						defaultPoseAnimationUrl={getPoseAnimationUrl(restingPose) ?? getPoseAnimationUrl('default')}
						portraitType={portraitType}
						vrmUrl={vrmUrl}
						hovers={hovers}
						shimmers={shimmers}
						assistantId={activeAssistantId}
						conversationId={activeConversationId}
						worldPortraitUrl={worldPortraitUrl}
					/>
				</div>
			)}

			<div className="flex-1 flex flex-col relative z-5 min-w-0">
				{!booted ? (
					<BootSequence onComplete={bootComplete} />
				) : (
					<Outlet context={context} />
				)}
			</div>

			<ToastContainer toasts={toasts} onDismiss={removeToast} />
		</div>
	);
}
import { useState, useEffect, useCallback } from 'react';
import { Outlet, Navigate, useNavigate } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api } from '../utils/api.js';
import { useEmotions } from '../hooks/useEmotions.js';
import { useToast } from '../hooks/useToast.js';
import useBackgroundNotices from '../hooks/useBackgroundNotices.js';
import Portrait from '../components/assistants/Portrait.jsx';
import Scanlines from '../components/Scanlines.jsx';
import BootSequence from '../components/BootSequence.jsx';
import ToastContainer from '../components/ToastContainer.jsx';

export default function AuthenticatedLayout() {
	const navigate = useNavigate();
	const [authState, setAuthState] = useState('checking');
	const [userId, setUserId] = useState(null);
	const [booted, setBooted] = useState(() => {
		return sessionStorage.getItem('vera-booted') === 'true';
	});
	const [currentEmotion, setCurrentEmotion] = useState('default');
	const [currentPose, setCurrentPose] = useState(null);
	const [loopingPose, setLoopingPose] = useState(null);
	const [activeAssistantId, setActiveAssistantId] = useState(null);
	const [activeConversationId, setActiveConversationId] = useState(null);
	const [hidePortrait, setHidePortrait] = useState(false);
	const [worldPortraitUrl, setWorldPortraitUrl] = useState(null);

	const { toasts, addToast, removeToast } = useToast();
	const { emotionNames, poses, fetchEmotions, getImageUrl, getVideoUrl, getVrmBlendshapes, getPoseBlendshapes, getPoseAnimationUrl, portraitType, vrmUrl, hovers, shimmers } = useEmotions(addToast);
	useBackgroundNotices(userId, addToast, navigate);

	useEffect(() => {
		api.get(route('user.show'))
			.then(async (res) => {
				if (res.ok) {
					const user = await res.json();
					setUserId(user.id);
					setAuthState('authenticated');
				} else {
					setAuthState('unauthenticated');
				}
			})
			.catch((error) => {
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
	const restingPose = poseNames.includes(loopingPose) ? loopingPose : 'default';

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
					<Outlet context={{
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
					}} />
				)}
			</div>

			<ToastContainer toasts={toasts} onDismiss={removeToast} />
		</div>
	);
}
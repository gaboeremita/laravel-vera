import { useState, useEffect, useCallback } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import useBackgroundNotices from '../hooks/useBackgroundNotices.ts';
import { useAppSelector } from '../store/hooks.ts';
import ActivePortrait from '../components/assistants/ActivePortrait.tsx';
import Scanlines from '../components/Scanlines.tsx';
import BootSequence from '../components/BootSequence.tsx';
import ToastContainer from '../components/ToastContainer.tsx';

export default function AuthenticatedLayout() {
	const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
	const [userId, setUserId] = useState<number | null>(null);
	const [booted, setBooted] = useState(() => {
		return sessionStorage.getItem('vera-booted') === 'true';
	});
	const isPortraitHidden = useAppSelector((state) => state.portrait.isHidden);
	useBackgroundNotices(userId);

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

	return (
		<div className="w-full h-screen bg-bg-0  flex relative overflow-hidden">
			<Scanlines />
			<div className="absolute inset-0 pointer-events-none z-[11] viewport-ambient" />

			{!isPortraitHidden && (
				<div className="w-[35%] min-w-50 max-w-400 shrink-0 border-r border-line-1 relative z-5">
					<ActivePortrait />
				</div>
			)}

			<div className="flex-1 flex flex-col relative z-5 min-w-0">
				{!booted ? (
					<BootSequence onComplete={bootComplete} />
				) : (
					<Outlet />
				)}
			</div>

			<ToastContainer />
		</div>
	);
}

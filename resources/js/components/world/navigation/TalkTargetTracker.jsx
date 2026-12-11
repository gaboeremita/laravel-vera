import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { chooseTalkTarget } from '../residents/talkTarget.js';

/** Reports who the user would talk to from where they stand, and when a resident they picked is too far away for it. */
export default function TalkTargetTracker({ residents, live, enabled, pickedResidentId, onChange, onPickedOutOfRange }) {
	const { playerState, residentPositions } = live;
	const reported = useRef(null);

	useFrame(() => {
		const foot = playerState.current?.footPosition;
		const target = enabled && foot ? chooseTalkTarget(residents, residentPositions.current, foot, pickedResidentId) : null;
		if (pickedResidentId !== null && target?.id !== pickedResidentId) onPickedOutOfRange();
		if (target?.id === reported.current?.id) return;
		reported.current = target;
		onChange(target);
	});

	return null;
}

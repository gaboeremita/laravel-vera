import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, Vector3 } from 'three';
import { MAX_MOVEMENT_DELTA, PLAYER_EYE_HEIGHT } from './collisionCheck.ts';
import { lerpAngle } from './angles.ts';
import { createStuckCheck } from './stuckCheck.ts';
import { isTypingTarget } from './keyboardFocus.ts';
import { getGroundHeight } from './groundHeight.ts';
import { GRAVITY, canJump, eyeHeightFor, flyingStep, jumpVelocity, landingDip, movementSpeed, nextMovementMode, swimEyeY, targetFov } from './playerMotion.ts';
import { playJump, playLanding } from '../audio/worldSounds.ts';
import { MAX_PITCH, clampLook, postureView, yawForDirection } from './playerPostures.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { Point, RestingPosture, Spot } from '../../../types/world.ts';
import type { WorldCollision } from './collisionCheck.ts';
import type { MovementMode } from './playerMotion.ts';
import type { PostureView } from './playerPostures.ts';

const UP = new Vector3(0, 1, 0);
const MOVEMENT_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const RUN_KEYS = ['KeyR'];
const GLIDE_SECONDS = 0.8;
const FACE_SECONDS = 0.4;
const EYE_EASE_RATE = 12;
const FOV_EASE_RATE = 6;
const MIN_SWIM_EYE_ABOVE_SURFACE = 0.1;
const DIP_RECOVERY_RATE = 8;

/** Where a glide takes the view, and how long it lasts. */
interface GlideTarget {
	toEye: Point;
	toYaw: number;
	toPitch: number;
	duration: number;
}

interface Glide extends GlideTarget {
	fromEye: Vector3;
	toEye: Vector3;
	fromYaw: number;
	fromPitch: number;
	elapsed: number;
	resolve: () => void;
}

/** The spot the player rests on, and where they stand up from it. */
interface Seat {
	spot: Spot;
	posture: RestingPosture;
	view: PostureView;
	exitFoot: Vector3;
	getTier: () => number;
	tier: number;
}

interface PlayerCallbacks {
	onPositionChange: (foot: Point) => void;
	onMovementChange: (mode: MovementMode) => void;
	onGetUpIntent: () => unknown;
	onMoveIntent: () => void;
	onBlockedByObject: (objectId: string) => void;
}

interface FirstPersonControllerProps extends PlayerCallbacks {
	collisionWorld: WorldCollision;
	navigation: LiveWorld['navigation'];
	spawnPosition: Vector3;
	spawnYaw?: number | null;
	enabled: boolean;
	playerState: LiveWorld['playerState'];
	playerCommands: LiveWorld['playerCommands'];
}

function playSound(play: () => void) {
	try {
		play();
	} catch (error) {
		console.error('[FirstPersonController] could not play a sound', error);
	}
}

function easeInOut(t: number) {
	return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Where the held movement keys point, turned to the way the user looks. */
function readDirection(target: Vector3, pressedKeys: Set<string>, yaw: number, speed: number) {
	target.set(0, 0, 0);
	if (pressedKeys.has('KeyW')) target.z -= 1;
	if (pressedKeys.has('KeyS')) target.z += 1;
	if (pressedKeys.has('KeyA')) target.x -= 1;
	if (pressedKeys.has('KeyD')) target.x += 1;
	if (target.lengthSq() > 0) target.normalize().applyAxisAngle(UP, yaw).multiplyScalar(speed);
}

export default function FirstPersonController({ collisionWorld, navigation, spawnPosition, spawnYaw = null, enabled, onPositionChange, playerState: playerStateRef, playerCommands: playerCommandsRef, onMovementChange, onGetUpIntent, onMoveIntent, onBlockedByObject }: FirstPersonControllerProps) {
	const { camera, gl } = useThree();
	const keys = useRef(new Set<string>());
	const runHeld = useRef(false);
	const crouchToggled = useRef(false);
	const yaw = useRef(0);
	const pitch = useRef(0);
	const direction = useRef(new Vector3());
	const footPosition = useRef(new Vector3());
	const lastReportedFoot = useRef(new Vector3());
	const spawnedWorld = useRef<WorldCollision>(null);
	const mode = useRef<MovementMode>('walking');
	const eyeOffset = useRef(PLAYER_EYE_HEIGHT);
	const elapsed = useRef(0);
	const reducedMotion = useRef(false);
	const seat = useRef<Seat>(null);
	const glide = useRef<Glide>(null);
	const activity = useRef<{ spotId: string | null; activityId: string | null }>({ spotId: null, activityId: null });
	const airborne = useRef<{ velocityY: number }>(null);
	const jumpRequested = useRef(false);
	const dip = useRef(0);
	const dragging = useRef(false);
	const [stuckCheck] = useState(createStuckCheck);
	const blockingObjectId = useRef<string>(null);
	const callbacks = useRef<PlayerCallbacks>({ onPositionChange, onMovementChange, onGetUpIntent, onMoveIntent, onBlockedByObject });
	const flying = useRef(false);
	const fastWalk = useRef(false);
	const rising = useRef(false);
	const descending = useRef(false);

	useEffect(() => {
		callbacks.current = { onPositionChange, onMovementChange, onGetUpIntent, onMoveIntent, onBlockedByObject };
	});

	useEffect(() => {
		const query = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion.current = query.matches;
		const change = (event: MediaQueryListEvent) => { reducedMotion.current = event.matches; };
		query.addEventListener('change', change);
		return () => query.removeEventListener('change', change);
	}, []);

	useEffect(() => {
		playerStateRef.current = { footPosition: { x: 0, y: 0, z: 0 }, movement: 'walking', posture: 'standing', spotId: null, activityId: null, approach: null };
	}, [playerStateRef]);

	useEffect(() => {
		const startGlide = ({ toEye, toYaw, toPitch, duration }: GlideTarget) => new Promise<void>((resolve) => {
			glide.current = {
				fromEye: camera.position.clone(),
				toEye: new Vector3(toEye.x, toEye.y, toEye.z),
				fromYaw: yaw.current,
				toYaw,
				fromPitch: pitch.current,
				toPitch,
				elapsed: 0,
				duration,
				resolve,
			};
		});

		playerCommandsRef.current = {
			settleOnSpot: async ({ spot, posture, getTier = () => 0 }) => {
				const tier = getTier();
				const view = postureView({ spot, posture, tier });
				// Spot approach points sit at seat height and may face a desk, so
				// the floor the user stood on to choose the activity is the one
				// sure place to stand back up on.
				const exitFoot = footPosition.current.clone();
				if (airborne.current) exitFoot.y = getGroundHeight(exitFoot.x, exitFoot.z, collisionWorld.octree, exitFoot.y - 4, exitFoot.y) ?? exitFoot.y;
				keys.current.clear();
				crouchToggled.current = false;
				airborne.current = null;
				seat.current = { spot, posture, view, exitFoot, getTier, tier };
				activity.current.spotId = spot.id;
				footPosition.current.copy(exitFoot);
				await startGlide({ toEye: view.eye, toYaw: view.yaw, toPitch: view.pitch, duration: GLIDE_SECONDS });
			},
			getUp: async () => {
				const held = seat.current;
				if (!held) return;
				await startGlide({ toEye: { x: held.exitFoot.x, y: held.exitFoot.y + PLAYER_EYE_HEIGHT, z: held.exitFoot.z }, toYaw: yaw.current, toPitch: 0, duration: GLIDE_SECONDS });
				seat.current = null;
				activity.current = { spotId: null, activityId: null };
				mode.current = 'walking';
				eyeOffset.current = PLAYER_EYE_HEIGHT;
				footPosition.current.copy(held.exitFoot);
			},
			faceToward: async (point) => {
				const toYaw = yawForDirection(point.x - footPosition.current.x, point.z - footPosition.current.z);
				await startGlide({ toEye: camera.position, toYaw, toPitch: pitch.current, duration: FACE_SECONDS });
			},
			setActivity: ({ spotId = null, activityId = null } = {}) => {
				activity.current = { spotId, activityId };
			},
			setFlying: (on) => {
				if (on === flying.current) return;
				flying.current = on;
				rising.current = false;
				descending.current = false;
				crouchToggled.current = false;
				airborne.current = on ? null : { velocityY: 0 };
			},
			setFastWalk: (on) => {
				fastWalk.current = on;
			},
			teleport: (position, facing = null) => {
				keys.current.clear();
				glide.current = null;
				seat.current = null;
				activity.current = { spotId: null, activityId: null };
				airborne.current = flying.current ? null : { velocityY: 0 };
				stuckCheck.reset();
				footPosition.current.set(position.x, position.y, position.z);
				if (facing !== null) yaw.current = facing + Math.PI;
			},
		};
		return () => { playerCommandsRef.current = null; };
	}, [camera, collisionWorld, playerCommandsRef, stuckCheck]);

	useEffect(() => {
		const canvas = gl.domElement;
		const pressedKeys = keys.current;
		const keyDown = (event: KeyboardEvent) => {
			if (!enabled || isTypingTarget(event.target)) return;
			const isMovement = MOVEMENT_KEYS.includes(event.code);
			const isRun = RUN_KEYS.includes(event.code);
			if (seat.current) {
				if (isMovement || event.code === 'Space') {
					event.preventDefault();
					if (!glide.current) void callbacks.current.onGetUpIntent();
				}
				return;
			}
			if (isMovement) {
				pressedKeys.add(event.code);
				if (activity.current.activityId) callbacks.current.onMoveIntent();
			}
			if (isRun) runHeld.current = true;
			if (flying.current && (event.code === 'Space' || event.code === 'KeyQ')) {
				event.preventDefault();
				if (event.code === 'Space') rising.current = true;
				else descending.current = true;
				return;
			}
			if (event.code === 'Space') {
				event.preventDefault();
				if (!event.repeat) {
					jumpRequested.current = true;
					if (activity.current.activityId) callbacks.current.onMoveIntent();
				}
			}
			if (event.code === 'KeyQ' && !event.repeat && mode.current !== 'swimming') crouchToggled.current = !crouchToggled.current;
		};
		const keyUp = (event: KeyboardEvent) => {
			pressedKeys.delete(event.code);
			if (event.code === 'Space') rising.current = false;
			if (event.code === 'KeyQ') descending.current = false;
			if (RUN_KEYS.includes(event.code)) runHeld.current = false;
		};
		const pointerDown = (event: PointerEvent) => {
			if (!enabled || event.button !== 0) return;
			dragging.current = true;
			canvas.setPointerCapture(event.pointerId);
			canvas.style.cursor = 'none';
		};
		const pointerUp = (event: PointerEvent) => {
			if (!dragging.current) return;
			dragging.current = false;
			if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
			canvas.style.cursor = '';
		};
		const mouseMove = (event: MouseEvent) => {
			if (!dragging.current || !enabled || glide.current) return;
			let nextYaw = yaw.current - event.movementX * 0.002;
			let nextPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch.current - event.movementY * 0.002));
			if (seat.current) ({ yaw: nextYaw, pitch: nextPitch } = clampLook({ yaw: nextYaw, pitch: nextPitch }, seat.current.view));
			yaw.current = nextYaw;
			pitch.current = nextPitch;
			camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ');
		};
		const blur = () => {
			pressedKeys.clear();
			runHeld.current = false;
			dragging.current = false;
			canvas.style.cursor = '';
		};
		const focusIn = (event: FocusEvent) => { if (isTypingTarget(event.target)) blur(); };
		canvas.addEventListener('pointerdown', pointerDown);
		canvas.addEventListener('pointerup', pointerUp);
		canvas.addEventListener('pointercancel', pointerUp);
		window.addEventListener('keydown', keyDown);
		window.addEventListener('keyup', keyUp);
		window.addEventListener('blur', blur);
		document.addEventListener('focusin', focusIn);
		document.addEventListener('mousemove', mouseMove);
		return () => {
			pressedKeys.clear();
			canvas.removeEventListener('pointerdown', pointerDown);
			canvas.removeEventListener('pointerup', pointerUp);
			canvas.removeEventListener('pointercancel', pointerUp);
			window.removeEventListener('keydown', keyDown);
			window.removeEventListener('keyup', keyUp);
			window.removeEventListener('blur', blur);
			document.removeEventListener('focusin', focusIn);
			document.removeEventListener('mousemove', mouseMove);
			dragging.current = false;
			canvas.style.cursor = '';
		};
	}, [camera, enabled, gl]);

	const writePlayerState = () => {
		if (!playerStateRef.current) return;
		playerStateRef.current = {
			footPosition: { x: footPosition.current.x, y: footPosition.current.y, z: footPosition.current.z },
			movement: mode.current,
			posture: seat.current?.posture ?? (mode.current === 'swimming' || mode.current === 'crouching' ? mode.current : 'standing'),
			spotId: activity.current.spotId,
			activityId: activity.current.activityId,
			approach: seat.current ? { x: seat.current.exitFoot.x, y: seat.current.exitFoot.y, z: seat.current.exitFoot.z } : null,
		};
	};

	const reportPosition = () => {
		if (lastReportedFoot.current.distanceToSquared(footPosition.current) <= 0.05) return;
		lastReportedFoot.current.copy(footPosition.current);
		const { x, y, z } = footPosition.current;
		callbacks.current.onPositionChange({ x, y, z });
	};

	useFrame(({ camera: activeCamera }, delta) => {
		if (!enabled) return;
		const step = Math.min(delta, MAX_MOVEMENT_DELTA);
		elapsed.current += delta;

		if (spawnedWorld.current !== collisionWorld) {
			spawnedWorld.current = collisionWorld;
			footPosition.current.copy(spawnPosition);
			activeCamera.position.set(spawnPosition.x, spawnPosition.y + PLAYER_EYE_HEIGHT, spawnPosition.z);
			if (spawnYaw !== null) {
				yaw.current = spawnYaw;
				pitch.current = 0;
				activeCamera.rotation.set(0, spawnYaw, 0, 'YXZ');
			}
			lastReportedFoot.current.copy(footPosition.current);
			stuckCheck.reset();
			callbacks.current.onPositionChange({ x: spawnPosition.x, y: spawnPosition.y, z: spawnPosition.z });
		}

		const activeGlide = glide.current;
		if (activeGlide) {
			activeGlide.elapsed += delta;
			const progress = Math.min(1, activeGlide.elapsed / activeGlide.duration);
			const eased = easeInOut(progress);
			activeCamera.position.lerpVectors(activeGlide.fromEye, activeGlide.toEye, eased);
			yaw.current = lerpAngle(activeGlide.fromYaw, activeGlide.toYaw, eased);
			pitch.current = activeGlide.fromPitch + (activeGlide.toPitch - activeGlide.fromPitch) * eased;
			activeCamera.rotation.set(pitch.current, yaw.current, 0, 'YXZ');
			if (progress >= 1) {
				glide.current = null;
				activeGlide.resolve();
			}
			writePlayerState();
			reportPosition();
			return;
		}

		if (seat.current) {
			const held = seat.current;
			const tier = held.getTier();
			if (tier !== held.tier) {
				held.tier = tier;
				held.view = postureView({ spot: held.spot, posture: held.posture, tier });
				const look = clampLook({ yaw: yaw.current, pitch: pitch.current }, held.view);
				glide.current = { fromEye: activeCamera.position.clone(), toEye: new Vector3(held.view.eye.x, held.view.eye.y, held.view.eye.z), fromYaw: yaw.current, toYaw: look.yaw, fromPitch: pitch.current, toPitch: look.pitch, elapsed: 0, duration: GLIDE_SECONDS, resolve: () => {} };
			}
			writePlayerState();
			reportPosition();
			return;
		}

		const foot = footPosition.current;
		const surfaceY = collisionWorld.waterSurfaceAbove(foot.x, foot.z, foot.y);
		const waterDepth = surfaceY === null ? 0 : surfaceY - foot.y;
		const setMode = (nextMode: MovementMode) => {
			if (nextMode === mode.current) return;
			mode.current = nextMode;
			callbacks.current.onMovementChange(nextMode);
		};
		if (flying.current) {
			setMode('walking');
			readDirection(direction.current, keys.current, yaw.current, movementSpeed(runHeld.current ? 'running' : 'walking', fastWalk.current));
			const next = flyingStep(foot, direction.current, rising.current, descending.current, step);
			foot.set(next.x, next.y, next.z);
			jumpRequested.current = false;
			stuckCheck.pause();
		} else if (!airborne.current) {
			const nextMode = nextMovementMode({ current: mode.current, runHeld: runHeld.current, crouchToggled: crouchToggled.current, waterDepth, moving: keys.current.size > 0 });
			if (nextMode === 'swimming') crouchToggled.current = false;
			setMode(nextMode);
		}

		if (!flying.current) {
			if (jumpRequested.current) {
				jumpRequested.current = false;
				if (canJump({ mode: mode.current, seated: false, airborne: Boolean(airborne.current) })) {
					crouchToggled.current = false;
					if (mode.current === 'crouching') setMode('walking');
					airborne.current = { velocityY: jumpVelocity() };
					playSound(playJump);
				}
			}

			readDirection(direction.current, keys.current, yaw.current, movementSpeed(mode.current, fastWalk.current));

			if (airborne.current) {
				airborne.current.velocityY -= GRAVITY * step;
				const velocity = { x: direction.current.x, y: airborne.current.velocityY, z: direction.current.z };
				const { landed } = collisionWorld.airStep(foot, velocity, step, true);
				airborne.current.velocityY = velocity.y;
				if (landed) {
					const fallSpeed = airborne.current.velocityY;
					airborne.current = null;
					dip.current = landingDip(fallSpeed, reducedMotion.current);
					playSound(() => playLanding(fallSpeed));
				}
			} else if (direction.current.lengthSq() > 0) {
				const result = collisionWorld.move(foot, direction.current.x * step, direction.current.z * step, { canFall: mode.current !== 'swimming', withBlockers: true });
				if (result === 'falling') airborne.current = { velocityY: 0 };
				if (collisionWorld.blockedBy !== blockingObjectId.current) {
					blockingObjectId.current = collisionWorld.blockedBy;
					if (blockingObjectId.current) callbacks.current.onBlockedByObject(blockingObjectId.current);
				}
			} else {
				blockingObjectId.current = null;
			}

			if (airborne.current || mode.current === 'swimming') stuckCheck.pause();
			else {
				const free = stuckCheck.freePlace({ position: foot, now: elapsed.current, collisionWorld, navigation: navigation.current });
				if (free) foot.copy(free);
			}
		}

		// The swimming body keeps walking along the pool floor so walls, steps
		// and objects in the water collide exactly as on land; only the view
		// rises to the surface.
		const targetEye = mode.current === 'swimming' && surfaceY !== null
			? swimEyeY(surfaceY, elapsed.current, reducedMotion.current) - foot.y
			: eyeHeightFor(mode.current);
		eyeOffset.current += (targetEye - eyeOffset.current) * (1 - Math.exp(-delta * EYE_EASE_RATE));
		dip.current *= Math.exp(-delta * DIP_RECOVERY_RATE);
		let eyeY = foot.y + eyeOffset.current - dip.current;
		if (mode.current === 'swimming' && surfaceY !== null) eyeY = Math.max(eyeY, surfaceY + MIN_SWIM_EYE_ABOVE_SURFACE);
		activeCamera.position.set(foot.x, eyeY, foot.z);

		if (activeCamera instanceof PerspectiveCamera) {
			const fov = targetFov(mode.current, reducedMotion.current);
			if (Math.abs(activeCamera.fov - fov) > 0.01) {
				activeCamera.fov += (fov - activeCamera.fov) * (1 - Math.exp(-delta * FOV_EASE_RATE));
				activeCamera.updateProjectionMatrix();
			}
		}

		writePlayerState();
		reportPosition();
	});

	return null;
}

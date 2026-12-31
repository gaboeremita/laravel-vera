import type { Clock } from 'three';

/**
 * Freezes the scene clock: every frame after this gets no time at all, so
 * nothing the frame loop drives moves, animates or counts down.
 */
export function freezeClock(clock: Clock): void {
	clock.stop();
}

/**
 * Starts the frozen clock again from where it stopped, so the time spent
 * paused never reaches the world: no jump in movement, and no timer that
 * thinks seconds went by.
 */
export function resumeClock(clock: Clock): void {
	clock.oldTime = performance.now();
	clock.running = true;
	clock.autoStart = true;
}

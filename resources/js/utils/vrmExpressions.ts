import type { ExpressionWeight } from '../types/assistants.ts';
import type { LoadedBody } from './clipBody.ts';

export const EXPRESSION_SUGGESTIONS = ['happy', 'sad', 'angry', 'relaxed', 'surprised', 'neutral', 'blink'];

/** How long an expression holds when no body animation sets its length. */
export const EXPRESSION_HOLD_SECONDS = 3.5;

const EASE_SECONDS = 0.3;

/**
 * Moves the face toward the target weights, and every other expression in `weights`
 * back to 0. `weights` holds the current ones and is updated. A blink is left out,
 * because it has its own timing.
 */
export function easeExpressions(body: LoadedBody, weights: Record<string, number>, targets: ExpressionWeight[], delta: number): void {
	const wanted: Record<string, number> = Object.fromEntries(targets.filter(({ expression }) => expression !== 'blink').map(({ expression, weight }) => [expression, weight]));
	const progress = Math.min(delta / EASE_SECONDS, 1);
	for (const name of new Set([...Object.keys(weights), ...Object.keys(wanted)])) {
		const current = weights[name] ?? 0;
		const eased = current + ((wanted[name] ?? 0) - current) * progress;
		weights[name] = eased;
		body.expressionManager?.setValue(name, eased);
	}
}

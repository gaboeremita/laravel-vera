export type AssistantBody = 'humanoid' | 'quadruped';

interface BodyTraits {
	modelExtension: string;
	carriesClips: boolean;
	speaks: boolean;
}

// What each assistant body can do, mirroring App\Enums\AssistantBody.
const BODIES: Record<string, BodyTraits> = {
	humanoid: { modelExtension: 'vrm', carriesClips: false, speaks: true },
	quadruped: { modelExtension: 'glb', carriesClips: true, speaks: false },
};

function bodyOf(body: AssistantBody | null | undefined): BodyTraits {
	const found = BODIES[body ?? 'humanoid'];
	if (!found) throw new Error(`Unknown assistant body "${body}"`);
	return found;
}

/** The file extension of the body's model and its low-detail version. */
export const modelExtension = (body?: AssistantBody | null): string => bodyOf(body).modelExtension;

/** Whether the model file carries the body's own animation clips, played by name. */
export const carriesClips = (body?: AssistantBody | null): boolean => bodyOf(body).carriesClips;

/** Whether it talks in words and is voiced; one that does not answers with sounds and actions. */
export const speaks = (body?: AssistantBody | null): boolean => bodyOf(body).speaks;

<?php

namespace App\Actions\World\Navigation;

use App\Models\World\Regions\Region;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ResolveUserActivity
{
    public const POSTURES = ['standing', 'crouching', 'sitting', 'lying', 'reclining', 'swimming'];

    /**
     * @return array<string, array<int, mixed>>
     */
    public static function rules(string $key = 'userState'): array
    {
        return [
            $key => ['nullable', 'array'],
            "{$key}.posture" => ["required_with:{$key}", 'string', Rule::in(self::POSTURES)],
            "{$key}.spotId" => ['nullable', 'string', 'max:100'],
            "{$key}.activityId" => ['nullable', 'string', 'max:100'],
            "{$key}.pose" => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * Someone's posture, the object and activity they are busy with, looked up in the world's layout, and the pose they hold.
     * A spot the layout no longer has, such as one saved before the region was rebuilt, leaves them standing where they are.
     *
     * @param  ?array{posture: string, spotId?: ?string, activityId?: ?string, pose?: ?string}  $userState
     * @param  string  $key  the request field the state came in, for validation messages
     * @return ?array{posture: string, object: ?array, activity: ?array, pose: ?string}
     *
     * @throws ValidationException
     */
    public function handle(Region $region, ?array $userState, string $key = 'userState'): ?array
    {
        $layout = $region->layout ?? [];
        if ($userState === null || empty($layout['zones'])) {
            return null;
        }

        $object = null;
        $spot = null;
        $spotId = $userState['spotId'] ?? null;
        if ($spotId !== null) {
            foreach ($layout['objects'] ?? [] as $candidate) {
                $spot = collect($candidate['spots'])->firstWhere('id', $spotId);
                if ($spot !== null) {
                    $object = $candidate;
                    break;
                }
            }

            if ($spot === null) {
                return ['posture' => 'standing', 'object' => null, 'activity' => null, 'pose' => null];
            }
        }

        $activity = null;
        $activityId = $userState['activityId'] ?? null;
        if ($activityId !== null) {
            $candidates = $spot !== null
                ? collect($spot['activities'])
                : collect($layout['zones'])->flatMap(fn (array $zone) => $zone['activities'] ?? []);
            $activity = $candidates->firstWhere('id', $activityId);

            if ($activity === null) {
                throw ValidationException::withMessages(["{$key}.activityId" => $spot !== null
                    ? 'This spot does not offer that activity.'
                    : 'No place in the world offers that activity.']);
            }
        }

        return ['posture' => $userState['posture'], 'object' => $object, 'activity' => $activity, 'pose' => $userState['pose'] ?? null];
    }
}

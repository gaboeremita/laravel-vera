<?php

namespace App\Services\AgentLoop\Tools\World;

use App\Helpers\Names;
use RuntimeException;

/**
 * The poses in a resident's own library, and which of them plays when they
 * do something.
 */
class ResidentPoses
{
    /** @var array<int, string> */
    public readonly array $names;

    /**
     * @param  array<string, array<int, string>>  $postures  the postures each pose exists in, by pose name
     */
    public function __construct(private readonly array $postures = [])
    {
        $this->names = array_keys($postures);
    }

    public function find(string $written): ?string
    {
        return collect($this->names)->first(fn (string $name) => Names::same($name, $written));
    }

    /**
     * The pose they chose by name; null when they chose none.
     *
     * @throws RuntimeException when they have no pose by that name
     */
    public function chosen(string $written): ?string
    {
        if ($written === '') {
            return null;
        }

        return $this->find($written)
            ?? throw new RuntimeException(sprintf('You have no pose called "%s". Your poses: %s.', $written, implode(', ', $this->names)));
    }

    /**
     * The pose they play for an activity: the one they chose, else the
     * activity's own pose when they have one by that name. It must have a
     * version for the activity's posture, since an activity never stands them
     * up; a chosen pose without one gives way to the activity's own pose.
     *
     * @param  array<string, mixed>  $activity
     */
    public function forActivity(array $activity, string $written): ?string
    {
        $posture = $this->postureOf($activity);
        $chosen = $this->chosen($written);
        if ($chosen !== null && $this->fits($chosen, $posture)) {
            return $chosen;
        }

        $own = $activity['pose'] ?? null;

        return $own === null ? null : collect($this->names)->first(fn (string $name) => Names::same($name, $own) && $this->fits($name, $posture));
    }

    /**
     * What to tell them when the pose they chose has no version for the
     * activity's posture and the activity's own pose plays instead.
     *
     * @param  array<string, mixed>  $activity
     */
    public function unfittingNote(array $activity, string $written): ?string
    {
        $posture = $this->postureOf($activity);
        $chosen = $this->chosen($written);
        if ($chosen === null || $this->fits($chosen, $posture)) {
            return null;
        }

        $fitting = collect($this->names)->filter(fn (string $name) => $this->fits($name, $posture))->reject(fn (string $name) => $name === 'default');

        return sprintf(
            'Your pose "%s" has no %s version, so the activity\'s own pose plays.%s',
            $chosen,
            $posture,
            $fitting->isEmpty() ? '' : ' Your '.$posture.' poses: '.$fitting->implode(', ').'.',
        );
    }

    /**
     * The pose parameter of a tool that starts an activity.
     *
     * @return array<string, mixed>
     */
    public function parameter(): array
    {
        $parameter = ['type' => 'string', 'description' => 'The pose of yours that fits this activity best, when its own pose is named differently from yours. It must be a pose you have in the posture the activity puts you in (a sitting pose for sitting down). Leave it out to use the activity\'s own pose.'];

        return $this->names === [] ? $parameter : [...$parameter, 'enum' => $this->names];
    }

    /**
     * @param  array<string, mixed>  $activity
     */
    private function postureOf(array $activity): string
    {
        return $activity['posture'] ?? 'standing';
    }

    private function fits(string $name, string $posture): bool
    {
        return in_array($posture, $this->postures[$name] ?? [], true);
    }
}

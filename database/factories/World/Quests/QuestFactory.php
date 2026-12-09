<?php

namespace Database\Factories\World\Quests;

use App\Models\World\Quests\Quest;
use App\Models\World\World;
use App\Models\World\Residents\WorldResident;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Quest>
 */
class QuestFactory extends Factory
{
    /**
     * A minimal valid definition: starts with the session, one beat finished by a flag.
     *
     * @return array<string, mixed>
     */
    public static function defaultDefinition(): array
    {
        return [
            'description' => 'Something needs doing.',
            'start' => ['mode' => 'auto'],
            'requires' => [],
            'repeatable' => false,
            'beats' => [self::beat('first', ['when' => ['flag' => 'firstDone']])],
            'complete' => null,
            'fail' => null,
            'rubric' => [
                'guidance' => 'Judge how it went.',
                'dimensions' => [['name' => 'care', 'description' => 'How carefully the player acted.']],
                'tiers' => [],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    public static function beat(string $id, array $attributes = []): array
    {
        return [
            'id' => $id,
            'text' => "Beat {$id}.",
            'hidden' => false,
            'requires' => [],
            'when' => ['flag' => "{$id}Done"],
            'knowledge' => [],
            'grants' => [],
            'questions' => [],
            ...$attributes,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_id' => World::factory(),
            'campaign_id' => null,
            'key' => fake()->unique()->slug(3),
            'title' => fake()->words(3, true),
            'definition' => self::defaultDefinition(),
        ];
    }

    public function autoStart(): static
    {
        return $this->withDefinition(['start' => ['mode' => 'auto']]);
    }

    public function offeredBy(WorldResident $giver): static
    {
        return $this->withDefinition(['start' => ['mode' => 'offer', 'giver' => $giver->id]]);
    }

    /**
     * @param  array<string, mixed>  $condition
     */
    public function offerWhen(array $condition): static
    {
        return $this->withStart(['offerWhen' => $condition]);
    }

    public function offerQuestion(string $text): static
    {
        return $this->withStart(['offerQuestion' => $text]);
    }

    public function repeatable(): static
    {
        return $this->withDefinition(['repeatable' => true]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $beats
     */
    public function withBeats(array $beats): static
    {
        return $this->withDefinition(['beats' => $beats]);
    }

    /**
     * Merges into `start`, making the quest start by offer and keeping the
     * giver an earlier state set.
     *
     * @param  array<string, mixed>  $changes
     */
    private function withStart(array $changes): static
    {
        return $this->state(function (array $attributes) use ($changes): array {
            $definition = $attributes['definition'] ?? self::defaultDefinition();

            return ['definition' => [...$definition, 'start' => [...($definition['start'] ?? []), 'mode' => 'offer', ...$changes]]];
        });
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    public function withDefinition(array $changes): static
    {
        return $this->state(fn (array $attributes) => ['definition' => [...($attributes['definition'] ?? self::defaultDefinition()), ...$changes]]);
    }
}

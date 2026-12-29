<?php

namespace Database\Factories\Assistants;

use App\Actions\Assistants\SavePickedNames;
use App\Enums\AssistantBody;
use App\Enums\AssistantKind;
use App\Models\Assistants\Assistant;
use App\Services\AgentLoop\ToolCatalog;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Assistant>
 */
class AssistantFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->firstName(),
            'slug' => fake()->unique()->slug(2),
            'description' => fake()->sentence(),
            'prompt' => [
                'identity' => [fake()->sentence()],
            ],
            'opening_message' => fake()->sentence(),
            'kind' => AssistantKind::Assistant,
        ];
    }

    /**
     * Gives them all of VERA's tools, so a test only picks tools when it is about them.
     */
    public function configure(): static
    {
        return $this->withTools(ToolCatalog::names());
    }

    /**
     * @param  list<string>  $names
     */
    public function withTools(array $names): static
    {
        return $this->afterCreating(fn (Assistant $assistant) => app(SavePickedNames::class)->handle($assistant->tools(), $names));
    }

    /**
     * Put term rule lines in a prompt section and pick that section for the term rule settings.
     *
     * @param  array{markTerms?: bool, swapInvariant?: bool, highlightMissing?: bool}  $settings
     */
    public function withTermRules(string $sectionText, array $settings = []): static
    {
        return $this->state(fn (array $attributes) => [
            'prompt' => [...($attributes['prompt'] ?? []), 'termRuleSection' => $sectionText],
            'agent_config' => [
                ...($attributes['agent_config'] ?? []),
                'termRules' => [
                    'section' => 'termRuleSection',
                    'markTerms' => false,
                    'swapInvariant' => false,
                    'highlightMissing' => false,
                    ...$settings,
                ],
            ],
        ]);
    }

    /**
     * A world NPC with a four-legged body that carries its own clips.
     */
    public function quadruped(): static
    {
        return $this->state(fn () => [
            'kind' => AssistantKind::WorldNpc,
            'body' => AssistantBody::Quadruped,
        ]);
    }

    /**
     * @param  array<int, string>  $names
     */
    public function withSentiments(array $names = ['romance', 'trust', 'liking']): static
    {
        return $this->state(fn () => [
            'sentiment_definitions' => collect($names)->map(fn (string $name) => ['name' => $name, 'description' => "-10 is no {$name} at all; 10 is all the {$name} there is."])->all(),
        ]);
    }
}

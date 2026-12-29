<?php

namespace Database\Factories\Conversations;

use App\Enums\SubagentKind;
use App\Models\Conversations\Message;
use App\Models\Conversations\Subagent;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Subagent>
 */
class SubagentFactory extends Factory
{
    public function definition(): array
    {
        return [
            'message_id' => Message::factory(),
            'run' => fake()->uuid(),
            'kind' => SubagentKind::Researcher,
            'title' => fake()->sentence(3),
            'task' => fake()->paragraph(),
        ];
    }
}

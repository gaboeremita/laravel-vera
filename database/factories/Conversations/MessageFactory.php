<?php

namespace Database\Factories\Conversations;

use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Message>
 */
class MessageFactory extends Factory
{
    public function definition(): array
    {
        $roles = ['user', 'assistant'];

        return [
            'conversation_id' => Conversation::factory(),
            'role' => fake()->randomElement($roles),
            'content' => fake()->paragraph(),
            'thinking' => fake()->optional(0.3)->paragraph(),
            'expression' => fake()->optional(0.5)->randomElement([
                ['emotion' => 'default'], ['emotion' => 'happy'], ['emotion' => 'angry'],
            ]),
        ];
    }
}

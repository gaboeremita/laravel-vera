<?php

namespace Database\Factories\Assistants;

use App\Models\Assistants\Sentiment;
use App\Models\Conversations\Conversation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Sentiment>
 */
class SentimentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'conversation_id' => Conversation::factory(),
            'values' => [],
        ];
    }
}

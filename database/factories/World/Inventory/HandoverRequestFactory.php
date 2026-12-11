<?php

namespace Database\Factories\World\Inventory;

use App\Models\Conversations\Conversation;
use App\Models\World\Inventory\HandoverRequest;
use App\Models\World\Inventory\Inventory;
use App\Models\World\Sessions\WorldSession;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<HandoverRequest>
 */
class HandoverRequestFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'world_session_id' => WorldSession::factory(),
            'conversation_id' => Conversation::factory(),
            'inventory_id' => Inventory::factory(),
            'credits' => 10,
            'items' => [],
            'reason' => fake()->sentence(3),
        ];
    }
}

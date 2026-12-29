<?php

namespace Database\Factories\Mcp;

use App\Models\Mcp\McpServer;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<McpServer>
 */
class McpServerFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => fake()->company(),
            'url' => 'https://fake-mcp.test',
            'token' => 'test-token',
        ];
    }
}

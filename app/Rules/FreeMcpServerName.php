<?php

namespace App\Rules;

use App\Models\Mcp\McpServer;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class FreeMcpServerName implements ValidationRule
{
    public function __construct(
        private readonly User $user,
        private readonly ?McpServer $server = null,
    ) {}

    /**
     * The name gives the tools of the server a prefix that no other server of the user has.
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            return;
        }

        $prefix = McpServer::namePrefixOf($value);

        if ($prefix === '') {
            $fail('The name needs at least one letter or number.');

            return;
        }

        $other = $this->user->mcpServers()->get()
            ->first(fn (McpServer $server): bool => ! $server->is($this->server) && $server->namePrefix() === $prefix);

        if ($other !== null) {
            $fail("The name is too close to \"{$other->name}\": the tools of both servers would start with {$prefix}__.");
        }
    }
}

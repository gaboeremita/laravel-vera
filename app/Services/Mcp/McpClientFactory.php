<?php

namespace App\Services\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use Closure;
use Laravel\Mcp\Client\Transport\HttpTransport;
use Throwable;

/**
 * Connects to MCP servers.
 */
class McpClientFactory
{
    /**
     * A connected client of the server at the address, sending the token when
     * there is one.
     */
    public function connect(string $url, ?string $token): McpClient
    {
        $client = (new McpClient(new HttpTransport($url)))->withoutCache();

        if (filled($token)) {
            $client->withToken($token);
        }

        return $client->connect();
    }

    /**
     * What `$question` gets from the server, over a connection opened for it.
     *
     * @template TAnswer
     *
     * @param  Closure(McpClient): TAnswer  $question
     * @return TAnswer
     *
     * @throws McpServerFailed
     */
    public function ask(McpServer $server, ?string $token, Closure $question): mixed
    {
        try {
            $client = $this->connect($server->url, $token);

            try {
                return $question($client);
            } finally {
                $client->disconnect();
            }
        } catch (Throwable $exception) {
            throw new McpServerFailed("{$server->name} couldn't be reached: {$exception->getMessage()}", previous: $exception);
        }
    }
}

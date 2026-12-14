<?php

namespace App\Services\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * The admin API of an MCP server, called with VERA's client token for it.
 */
class McpServerAdmin
{
    /**
     * @return array{id: string, token: string}
     *
     * @throws McpServerFailed
     */
    public function createAssistant(McpServer $server, string $name): array
    {
        $response = $this->send($server, fn (PendingRequest $request) => $request->post($this->url($server, 'admin/assistants'), ['name' => $name]));
        $created = $response->json();

        if (! isset($created['id'], $created['token'])) {
            throw new McpServerFailed("{$server->name} created the assistant but didn't return its id and token.");
        }

        return ['id' => (string) $created['id'], 'token' => (string) $created['token']];
    }

    /**
     * An assistant the server no longer has counts as revoked.
     *
     * @throws McpServerFailed
     */
    public function revokeAssistant(McpServer $server, string $remoteId): void
    {
        $this->send($server, fn (PendingRequest $request) => $request->delete($this->url($server, "admin/assistants/{$remoteId}")), allowNotFound: true);
    }

    /**
     * @param  callable(PendingRequest): Response  $call
     */
    private function send(McpServer $server, callable $call, bool $allowNotFound = false): Response
    {
        try {
            $response = $call(Http::withToken((string) $server->token)->acceptJson()->timeout(15));
        } catch (ConnectionException $exception) {
            throw new McpServerFailed("{$server->name} couldn't be reached: {$exception->getMessage()}", previous: $exception);
        }

        if ($response->failed() && ! ($allowNotFound && $response->notFound())) {
            $reason = $response->json('message') ?? $response->json('error') ?? $response->body();
            throw new McpServerFailed("{$server->name} answered {$response->status()}: {$reason}");
        }

        return $response;
    }

    private function url(McpServer $server, string $path): string
    {
        return rtrim($server->url, '/').'/'.$path;
    }
}

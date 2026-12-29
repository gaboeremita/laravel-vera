<?php

namespace App\Services\Mcp;

use App\Exceptions\McpServerFailed;
use App\Models\Mcp\McpServer;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * The admin API of an MCP server that manages its assistants, at the path it
 * declares, called with VERA's client token for it.
 */
class McpServerAdmin
{
    public function __construct(private readonly McpServerCapabilities $capabilities) {}

    /**
     * @return array{id: string, token: string}
     *
     * @throws McpServerFailed
     */
    public function createAssistant(McpServer $server, string $name): array
    {
        $response = $this->send($server, fn (PendingRequest $request) => $request->post($this->url($server, 'assistants'), ['name' => $name]));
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
        $this->send($server, fn (PendingRequest $request) => $request->delete($this->url($server, "assistants/{$remoteId}")), allowNotFound: true);
    }

    /**
     * Every role the server can give its assistants.
     *
     * @return list<array{id: string, name: string}>
     *
     * @throws McpServerFailed
     */
    public function roles(McpServer $server): array
    {
        return $this->send($server, fn (PendingRequest $request) => $request->get($this->url($server, 'roles')))->json();
    }

    /**
     * What is inside one group of the role's permissions, or its outermost
     * groups. A group with a `key` is read separately, by that key; any other
     * comes with its contents.
     *
     * @return array{groups: list<array<string, mixed>>, permissions: list<array{name: string, description?: string}>}
     *
     * @throws McpServerFailed
     */
    public function rolePermissions(McpServer $server, string $roleId, ?string $group = null): array
    {
        return $this->send($server, fn (PendingRequest $request) => $request->get(
            $this->url($server, 'roles/'.rawurlencode($roleId).'/permissions'),
            $group === null ? [] : ['group' => $group],
        ))->json();
    }

    /**
     * @return list<string>
     *
     * @throws McpServerFailed
     */
    public function assistantRoleIds(McpServer $server, string $remoteId): array
    {
        $roles = $this->send($server, fn (PendingRequest $request) => $request->get($this->url($server, "assistants/{$remoteId}/roles")))->json();

        return array_map(fn (array $role) => (string) $role['id'], $roles);
    }

    /**
     * @param  list<string>  $roleIds
     *
     * @throws McpServerFailed
     */
    public function replaceAssistantRoles(McpServer $server, string $remoteId, array $roleIds): void
    {
        $this->send($server, fn (PendingRequest $request) => $request->put($this->url($server, "assistants/{$remoteId}/roles"), ['roleIds' => $roleIds]));
    }

    /**
     * Those of the given actions that the assistant asked for.
     *
     * @param  list<string>  $actionIds
     * @return list<array<string, mixed>>
     *
     * @throws McpServerFailed
     */
    public function actions(McpServer $server, string $remoteId, array $actionIds): array
    {
        return $this->send($server, fn (PendingRequest $request) => $request->get(
            $this->url($server, "assistants/{$remoteId}/actions"),
            ['ids' => implode(',', $actionIds)],
        ))->json();
    }

    /**
     * Some of the rows an action changes, from the offset on.
     *
     * @return list<array{before: ?array<string, mixed>, after: ?array<string, mixed>}>
     *
     * @throws McpServerFailed
     */
    public function actionRows(McpServer $server, string $remoteId, string $actionId, int $offset): array
    {
        return $this->send($server, fn (PendingRequest $request) => $request->get(
            $this->url($server, "assistants/{$remoteId}/actions/".rawurlencode($actionId).'/rows'),
            ['offset' => $offset],
        ))->json();
    }

    /**
     * Approves an action, which runs it, or denies it. The version is the one
     * the user decided on; the server refuses the decision when it has changed.
     *
     * @return array<string, mixed> the action after the decision
     *
     * @throws McpServerFailed
     */
    public function decideAction(McpServer $server, string $remoteId, string $actionId, string $version, bool $approve): array
    {
        $decision = $approve ? 'approve' : 'deny';

        return $this->send($server, fn (PendingRequest $request) => $request->timeout(config('agent.mcp_tool_timeout'))->post(
            $this->url($server, "assistants/{$remoteId}/actions/".rawurlencode($actionId)."/{$decision}"),
            ['version' => $version],
        ))->json();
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
        return $this->capabilities->of($server)->administrationUrl($server->name, $server->url).'/'.$path;
    }
}

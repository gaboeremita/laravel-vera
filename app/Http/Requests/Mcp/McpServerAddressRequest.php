<?php

namespace App\Http\Requests\Mcp;

use App\Models\Mcp\McpServer;
use Illuminate\Foundation\Http\FormRequest;

/**
 * An MCP server as the form has it, saved or not. On a saved server, a missing
 * name, URL or token is the one saved for it, and while its URL and token are
 * the saved ones, so is what it offers. A URL on another host leaves out the
 * saved token, which belongs to the first one. The token comes in the body, so
 * requests that read from a server this way are POSTs.
 */
class McpServerAddressRequest extends FormRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'mcpServerId' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'max:255'],
            'url' => ['required_without:mcpServerId', 'nullable', 'string', 'url', 'max:255'],
            'token' => ['nullable', 'string'],
        ];
    }

    public function mcpServer(): McpServer
    {
        $validated = $this->validated();
        $saved = isset($validated['mcpServerId']) ? $this->user()->mcpServers()->findOrFail($validated['mcpServerId']) : null;

        $url = $validated['url'] ?? $saved?->url;
        $isSavedAddress = $saved !== null && $url === $saved->url && ! isset($validated['token']);

        return new McpServer([
            'name' => $validated['name'] ?? $saved?->name ?? $validated['url'],
            'url' => $url,
            'token' => $validated['token'] ?? ($saved?->sharesOriginWith($url) ? $saved->token : null),
            'capabilities' => $isSavedAddress ? $saved->capabilities : null,
        ]);
    }
}

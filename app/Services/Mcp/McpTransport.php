<?php

namespace App\Services\Mcp;

use Illuminate\Http\Client\PendingRequest;
use Laravel\Mcp\Client\Transport\HttpTransport;
use Psr\Http\Message\ResponseInterface;

/**
 * The HTTP connection to an MCP server, which stops reading an answer that is
 * larger than the memory of a turn can take.
 */
class McpTransport extends HttpTransport
{
    protected function request(array $headers = []): PendingRequest
    {
        return parent::request($headers)->withResponseMiddleware(
            fn (ResponseInterface $response): ResponseInterface => $response->withBody(
                new LimitedAnswer($response->getBody(), config('agent.mcp_result_size')),
            ),
        );
    }
}

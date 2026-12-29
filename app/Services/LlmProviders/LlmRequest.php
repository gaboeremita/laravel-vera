<?php

namespace App\Services\LlmProviders;

use App\Contracts\AnswerBuilder;
use App\Exceptions\ProviderFailed;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * One request to a model's API, answered whole or as it is written.
 */
final readonly class LlmRequest
{
    /**
     * @param  array<string, string>  $headers
     * @param  array<string, mixed>  $body
     * @param  int  $timeout  the seconds the complete answer can take
     */
    public function __construct(
        private string $url,
        private array $headers,
        private array $body,
        private int $timeout,
    ) {}

    /**
     * @return array<string, mixed>
     *
     * @throws ProviderFailed
     */
    public function send(): array
    {
        return $this->withoutError($this->post(['stream' => false])->json() ?? []);
    }

    /**
     * Gives the builder each part of the answer as it arrives. An API that
     * doesn't stream sends the answer whole, which is returned as it is.
     *
     * @return array<string, mixed>
     *
     * @throws ProviderFailed
     */
    public function stream(AnswerBuilder $builder): array
    {
        $deadline = now()->addSeconds($this->timeout);
        $response = $this->post(['stream' => true], ['stream' => true]);

        if (! str_starts_with($response->header('Content-Type'), 'text/event-stream')) {
            return $this->withoutError($response->json() ?? []);
        }

        foreach ((new StreamedAnswer($response->toPsrResponse()->getBody(), $deadline))->events() as $event) {
            $builder->add($this->withoutError($event));
        }

        return $builder->isComplete() ? $builder->answer() : throw new ProviderFailed('The connection to the LLM provider closed before the answer was complete.');
    }

    /**
     * @param  array<string, mixed>  $fields
     * @param  array<string, mixed>  $options
     */
    private function post(array $fields, array $options = []): Response
    {
        try {
            $response = Http::timeout($this->timeout)->withHeaders($this->headers)->withOptions($options)->post($this->url, [...$this->body, ...$fields]);
        } catch (ConnectionException $e) {
            throw new ProviderFailed('Failed to connect to LLM provider: '.$e->getMessage(), previous: $e);
        }

        if ($response->failed()) {
            Log::error('[LlmRequest] LLM request failed', ['status' => $response->status(), 'body' => $response->body()]);
            throw new ProviderFailed('LLM request failed: '.$response->body());
        }

        return $response;
    }

    /**
     * An API can report an error with a successful status, also halfway through an answer.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function withoutError(array $data): array
    {
        if (isset($data['error'])) {
            Log::error('[LlmRequest] LLM error', ['error' => $data['error']]);
            throw new ProviderFailed('LLM error: '.($data['error']['message'] ?? 'Unknown error'));
        }

        return $data;
    }
}

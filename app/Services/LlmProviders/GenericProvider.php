<?php

namespace App\Services\LlmProviders;

use App\Contracts\LlmProvider;
use App\DTOs\LlmResponse;
use App\DTOs\ToolCallRequest;
use App\Models\Ai\AiModel;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class GenericProvider implements LlmProvider
{
    public function __construct(
        private readonly string $url,
        private readonly ?string $apiKey,
        private readonly LlmRequestSettings $settings,
        private readonly ?string $thinkingKey,
        private readonly bool $cacheMarks,
    ) {}

    public static function fromModel(AiModel $aiModel): static
    {
        return new static(
            url: $aiModel->provider->url,
            apiKey: $aiModel->provider->api_key,
            settings: LlmRequestSettings::fromModel($aiModel),
            thinkingKey: $aiModel->thinking_key,
            cacheMarks: (bool) $aiModel->cache_marks,
        );
    }

    public function chat(array $messages, array $options = [], array $tools = [], ?string $conversationKey = null): LlmResponse
    {
        $payload = [
            ...$this->settings->fields($options, $conversationKey),
            'messages' => array_map([$this, 'formatMessage'], $messages),
        ];

        if (! empty($tools)) {
            $payload['tools'] = array_map(fn (array $tool) => [
                'type' => 'function',
                'function' => [
                    'name' => $tool['name'],
                    'description' => $tool['description'],
                    'parameters' => $tool['parameters'],
                ],
            ], $tools);
        }

        try {
            $response = Http::timeout($this->settings->timeout)
                ->withHeaders($this->apiKey ? ['Authorization' => "Bearer {$this->apiKey}"] : [])
                ->post($this->url, $payload);
        } catch (ConnectionException $e) {
            throw new RuntimeException('Failed to connect to LLM provider: '.$e->getMessage(), previous: $e);
        }

        if ($response->failed()) {
            Log::error('[GenericProvider] LLM request failed', ['status' => $response->status(), 'body' => $response->body()]);
            throw new RuntimeException('LLM request failed: '.$response->body());
        }

        $data = $response->json();

        if (isset($data['error'])) {
            Log::error('[GenericProvider] LLM error', ['error' => $data['error']]);
            throw new RuntimeException('LLM error: '.($data['error']['message'] ?? 'Unknown error'));
        }

        $choice = $data['choices'][0]['message'] ?? [];

        $toolCalls = array_map(fn (array $toolCall) => new ToolCallRequest(
            id: $toolCall['id'],
            name: $toolCall['function']['name'],
            arguments: json_decode($toolCall['function']['arguments'], associative: true) ?? [],
        ), $choice['tool_calls'] ?? []);

        $content = $choice['content'] ?? '';
        $thinking = $this->thinkingKey ? ($choice[$this->thinkingKey] ?? null) : null;

        /**
         * Some reasoning models (e.g. DeepSeek) occasionally skip reasoning and deliver
         * the whole reply in the reasoning field with empty content.
         */
        if ($toolCalls === [] && blank($content) && filled($thinking)) {
            $content = $thinking;
            $thinking = null;
        }

        return new LlmResponse(
            content: $content,
            thinking: $thinking,
            toolCalls: $toolCalls,
            usage: $data['usage'] ?? null,
        );
    }

    private function formatMessage(array $message): array
    {
        if ($message['role'] === 'tool') {
            return [
                'role' => 'tool',
                'tool_call_id' => $message['tool_call_id'],
                'content' => $message['content'] ?? '',
            ];
        }

        if (! empty($message['tool_calls'])) {
            /**
             * Reasoning models (e.g. DeepSeek) plan the reply in their reasoning before a tool call;
             * without it sent back, the request after the tool result loses that plan.
             */
            $reasoning = $this->thinkingKey && filled($message['thinking'] ?? null) ? [$this->thinkingKey => $message['thinking']] : [];

            return [
                'role' => 'assistant',
                'content' => is_array($message['content'] ?? null) ? PromptParts::join($message['content']) : ($message['content'] ?? null),
                ...$reasoning,
                'tool_calls' => array_map(fn (array $toolCall) => [
                    'id' => $toolCall['id'],
                    'type' => 'function',
                    'function' => [
                        'name' => $toolCall['name'],
                        'arguments' => json_encode((object) $toolCall['arguments']),
                    ],
                ], $message['tool_calls']),
            ];
        }

        $content = $message['content'] ?? '';

        if (empty($message['images'])) {
            return [
                'role' => $message['role'],
                'content' => is_array($content) ? PromptParts::format($this->cacheMarks, $content) : $content,
            ];
        }

        $parts = is_array($content) ? PromptParts::blocks($this->cacheMarks, $content) : ($content !== '' ? [['type' => 'text', 'text' => $content]] : []);

        foreach ($message['images'] as $image) {
            $parts[] = [
                'type' => 'image_url',
                'image_url' => ['url' => "data:image/jpeg;base64,{$image}"],
            ];
        }

        return [
            'role' => $message['role'],
            'content' => $parts,
        ];
    }
}

<?php

namespace App\Services\LlmProviders;

use App\Contracts\LlmProvider;
use App\DTOs\LlmResponse;
use App\DTOs\ToolCallRequest;
use App\Exceptions\ProviderFailed;
use App\Models\Ai\AiModel;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class AnthropicProvider implements LlmProvider
{
    private const string DEFAULT_VERSION = '2023-06-01';

    public function __construct(
        private readonly string $url,
        private readonly ?string $apiKey,
        private readonly string $version,
        private readonly LlmRequestSettings $settings,
        private readonly bool $cacheMarks,
    ) {}

    public static function fromModel(AiModel $aiModel): static
    {
        return new static(
            url: $aiModel->provider->url,
            apiKey: $aiModel->provider->api_key,
            version: $aiModel->config['version'] ?? self::DEFAULT_VERSION,
            settings: LlmRequestSettings::fromModel($aiModel),
            cacheMarks: (bool) $aiModel->cache_marks,
        );
    }

    public function chat(array $messages, array $tools = [], ?string $conversationKey = null): LlmResponse
    {
        $systemParts = [];
        $chatMessages = [];

        foreach ($messages as $message) {
            if ($message['role'] === 'system') {
                $content = $message['content'];
                $systemParts = [...$systemParts, ...(is_array($content) ? $content : [['type' => 'text', 'text' => $content]])];
            } else {
                $chatMessages[] = $this->formatMessage($message);
            }
        }

        $body = [
            ...$this->settings->fields($conversationKey),
            'messages' => $chatMessages,
        ];

        if ($systemParts !== []) {
            $body['system'] = PromptParts::format($this->cacheMarks, $systemParts);
        }

        if (! empty($tools)) {
            $body['tools'] = array_map(fn (array $tool) => [
                'name' => $tool['name'],
                'description' => $tool['description'],
                'input_schema' => $tool['parameters'],
            ], $tools);
        }

        try {
            $response = Http::timeout($this->settings->timeout)
                ->withHeaders([
                    'anthropic-version' => $this->version,
                    ...($this->apiKey ? ['x-api-key' => $this->apiKey] : []),
                ])
                ->post("{$this->url}/messages", $body);
        } catch (ConnectionException $e) {
            throw new ProviderFailed('Failed to connect to LLM provider: '.$e->getMessage(), previous: $e);
        }

        if ($response->failed()) {
            throw new ProviderFailed($response->body());
        }

        $data = $response->json();

        $content = '';
        $thinking = null;
        $toolCalls = [];

        foreach ($data['content'] ?? [] as $block) {
            if ($block['type'] === 'text') {
                $content = $block['text'];
            } elseif ($block['type'] === 'thinking') {
                $thinking = $block['thinking'];
            } elseif ($block['type'] === 'tool_use') {
                $toolCalls[] = new ToolCallRequest(
                    id: $block['id'],
                    name: $block['name'],
                    arguments: $block['input'],
                );
            }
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
            $content = $message['content'] ?? '';
            $decoded = json_decode($content, true);
            $isError = is_array($decoded) && array_key_exists('error', $decoded);

            return [
                'role' => 'user',
                'content' => [[
                    'type' => 'tool_result',
                    'tool_use_id' => $message['tool_call_id'],
                    'content' => $isError ? (string) ($decoded['error'] ?? $content) : $content,
                    'is_error' => $isError,
                ]],
            ];
        }

        if (! empty($message['tool_calls'])) {
            $parts = [];
            $text = is_array($message['content'] ?? null) ? PromptParts::join($message['content']) : ($message['content'] ?? '');

            if ($text !== '') {
                $parts[] = ['type' => 'text', 'text' => $text];
            }

            foreach ($message['tool_calls'] as $toolCall) {
                $parts[] = [
                    'type' => 'tool_use',
                    'id' => $toolCall['id'],
                    'name' => $toolCall['name'],
                    'input' => (object) $toolCall['arguments'],
                ];
            }

            return [
                'role' => 'assistant',
                'content' => $parts,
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
                'type' => 'image',
                'source' => [
                    'type' => 'base64',
                    'media_type' => 'image/jpeg',
                    'data' => $image,
                ],
            ];
        }

        return [
            'role' => $message['role'],
            'content' => $parts,
        ];
    }
}

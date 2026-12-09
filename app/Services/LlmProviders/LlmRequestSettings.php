<?php

namespace App\Services\LlmProviders;

use App\Builders\ParameterBuilder;
use App\Models\Ai\AiModel;

/**
 * What a model's saved settings add to every chat request, whichever API format it uses.
 */
final readonly class LlmRequestSettings
{
    /**
     * @param  array<string, mixed>  $fields
     */
    private function __construct(
        private array $fields,
        private ?string $conversationKeyField,
        public int $timeout,
    ) {}

    public static function fromModel(AiModel $aiModel): self
    {
        $params = [
            ...(new ParameterBuilder)->build($aiModel->provider->config_schema ?? [], $aiModel->config ?? []),
            ...$aiModel->additional_config ?? [],
        ];
        $timeout = $params['timeout'] ?? config('ai.default.config.timeout');
        unset($params['timeout']);

        return new self(
            fields: ['model' => $aiModel->endpoint, 'stream' => config('ai.stream', false), ...$params],
            conversationKeyField: $aiModel->conversation_key_field,
            timeout: (int) $timeout,
        );
    }

    /**
     * @param  array<string, mixed>  $options  settings for this request only, used over the model's own
     * @return array<string, mixed>
     */
    public function fields(array $options, ?string $conversationKey): array
    {
        return [
            ...$this->fields,
            ...$options,
            ...($this->conversationKeyField && $conversationKey !== null ? [$this->conversationKeyField => $conversationKey] : []),
        ];
    }
}

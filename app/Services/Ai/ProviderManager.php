<?php

namespace App\Services\Ai;

use App\Models\Ai\ProviderModel;
use App\Models\Assistants\AssistantUser;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;

/**
 * Finds the model an assistant uses for one kind of AI service, and builds the client that calls it.
 *
 * @template TModel of ProviderModel
 * @template TClient of object
 */
abstract class ProviderManager
{
    /**
     * @return class-string<TModel>
     */
    abstract protected function modelClass(): string;

    /**
     * The assistant setting that holds the id of the selected model.
     */
    abstract protected function settingKey(): string;

    /**
     * Where config/ai.php describes the fallback model.
     */
    abstract protected function configKey(): string;

    /**
     * @return TClient
     */
    public function forAssistantUser(AssistantUser $assistantUser): object
    {
        return $this->forModel($this->selectedModel($assistantUser));
    }

    /**
     * The client for the given model, or for the fallback model when there is none.
     *
     * @param  TModel|null  $model
     * @return TClient
     *
     * @throws InvalidArgumentException when it needs the fallback model and none is configured
     */
    public function forModel(?ProviderModel $model): object
    {
        $model ??= $this->fallbackModel();

        return $model->provider->format->providerClass()::fromModel($model);
    }

    /**
     * The user's model selected for the assistant, or null when they use the fallback model.
     *
     * @return TModel|null
     */
    public function selectedModel(AssistantUser $assistantUser): ?ProviderModel
    {
        return $this->modelInSetting($assistantUser, $this->settingKey());
    }

    /**
     * The user's model whose id the setting holds, or null when it holds none.
     *
     * @return TModel|null
     */
    protected function modelInSetting(AssistantUser $assistantUser, string $setting): ?ProviderModel
    {
        $modelId = $assistantUser->setting($setting);

        if ($modelId === null) {
            return null;
        }

        $model = $this->modelClass()::with('provider')
            ->ownedBy($assistantUser->user_id)
            ->find($modelId);

        if ($model === null) {
            Log::warning('The model selected for the assistant no longer exists. Using the one it falls back to.', [
                'setting' => $setting,
                'model_id' => $modelId,
                'user_id' => $assistantUser->user_id,
                'assistant_id' => $assistantUser->assistant_id,
            ]);
        }

        return $model;
    }

    /**
     * The model described in config/ai.php, built in memory.
     *
     * @return TModel
     *
     * @throws InvalidArgumentException when none is configured
     */
    public function fallbackModel(): ProviderModel
    {
        $config = config($this->configKey()) ?? [];

        if (! $this->isConfigured($config)) {
            throw new InvalidArgumentException("No fallback model is configured in {$this->configKey()}.");
        }

        $model = new ($this->modelClass())([
            'name' => $config['model'],
            'endpoint' => $config['model'],
            ...$this->fallbackAttributes($config),
        ]);

        return $model->setRelation('provider', $model->provider()->make([
            'url' => $config['url'],
            'api_key' => $config['key'],
            'format' => $config['format'],
        ]));
    }

    /**
     * @param  array<string, mixed>  $config
     */
    protected function isConfigured(array $config): bool
    {
        return filled($config['url'] ?? null);
    }

    /**
     * The model attributes the fallback model has besides its name and endpoint.
     *
     * @param  array<string, mixed>  $config
     * @return array<string, mixed>
     */
    protected function fallbackAttributes(array $config): array
    {
        return ['config' => ['timeout' => $config['timeout']]];
    }
}

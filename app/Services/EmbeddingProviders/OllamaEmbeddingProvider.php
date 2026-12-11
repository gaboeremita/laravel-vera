<?php

namespace App\Services\EmbeddingProviders;

use App\Contracts\EmbeddingProvider;
use App\Exceptions\ProviderFailed;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class OllamaEmbeddingProvider implements EmbeddingProvider
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $model,
    ) {}

    public function embed(string $text): array
    {
        return $this->embedBatch([$text])[0];
    }

    public function embedBatch(array $texts): array
    {
        try {
            $response = Http::baseUrl($this->baseUrl)
                ->timeout(30)
                ->post('/api/embed', [
                    'model' => $this->model,
                    'input' => $texts,
                ]);
        } catch (ConnectionException $e) {
            throw new ProviderFailed('Failed to connect to Ollama: '.$e->getMessage());
        }

        if ($response->failed()) {
            throw new ProviderFailed('Ollama embedding request failed: '.$response->body());
        }

        $embeddings = $response->json('embeddings');

        if (! $embeddings || count($embeddings) !== count($texts)) {
            throw new ProviderFailed('Unexpected embedding response from Ollama');
        }

        return $embeddings;
    }
}

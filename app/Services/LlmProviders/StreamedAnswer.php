<?php

namespace App\Services\LlmProviders;

use App\Exceptions\ProviderFailed;
use Carbon\CarbonInterface;
use Generator;
use GuzzleHttp\Psr7\Utils;
use Illuminate\Support\Str;
use Psr\Http\Message\StreamInterface;
use RuntimeException;

/**
 * Reads the server-sent events of an answer while its model writes it.
 */
final readonly class StreamedAnswer
{
    private const string DATA = 'data:';

    private const string END = '[DONE]';

    public function __construct(private StreamInterface $body, private CarbonInterface $deadline) {}

    /**
     * @return Generator<int, array<string, mixed>>
     *
     * @throws ProviderFailed when it takes too long
     */
    public function events(): Generator
    {
        foreach ($this->lines() as $line) {
            $data = str_starts_with($line, self::DATA) ? trim(Str::after($line, self::DATA)) : '';

            if ($data !== '' && $data !== self::END) {
                yield json_decode($data, associative: true, flags: JSON_THROW_ON_ERROR);
            }
        }
    }

    /**
     * The complete lines. What a closed connection leaves without its line end is not one.
     *
     * @return Generator<int, string>
     */
    private function lines(): Generator
    {
        while (! $this->body->eof()) {
            $line = $this->readLine();

            if (str_ends_with($line, "\n")) {
                yield $line;
            }
        }
    }

    /**
     * Reads no further than the line, since asking for more bytes waits until they have all arrived.
     */
    private function readLine(): string
    {
        if ($this->deadline->isPast()) {
            throw new ProviderFailed('The LLM provider took too long to finish its answer.');
        }

        try {
            return Utils::readLine($this->body);
        } catch (RuntimeException $e) {
            throw new ProviderFailed('The LLM provider stopped answering: '.$e->getMessage(), previous: $e);
        }
    }
}

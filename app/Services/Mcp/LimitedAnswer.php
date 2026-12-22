<?php

namespace App\Services\Mcp;

use GuzzleHttp\Psr7\StreamDecoratorTrait;
use Illuminate\Support\Number;
use Psr\Http\Message\StreamInterface;
use RuntimeException;

/**
 * The body of a server's answer, which fails as soon as more megabytes arrive than allowed.
 */
class LimitedAnswer implements StreamInterface
{
    use StreamDecoratorTrait;

    private int $bytesRead = 0;

    public function __construct(private StreamInterface $stream, private readonly int $megabytes) {}

    /**
     * @throws RuntimeException
     */
    public function read($length): string
    {
        $bytes = $this->stream->read($length);
        $this->bytesRead += strlen($bytes);

        if ($this->bytesRead > $this->megabytes * 1024 * 1024) {
            throw new RuntimeException('The answer is larger than '.Number::format($this->megabytes).' MB, so none of it was read. Ask for less: let the query total the rows by what you compare, and take only the columns you use. Read single records only for the few cases that need them.');
        }

        return $bytes;
    }
}

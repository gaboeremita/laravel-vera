<?php

namespace App\DTOs;

/**
 * The columns of a table that a chart draws.
 */
class ChartColumns
{
    /**
     * @param  list<string>  $y  the figures
     * @param  ?string  $seriesBy  its values each become a series
     * @param  ?string  $pointName  what a dot is called
     * @param  ?string  $size  how big a dot is
     */
    public function __construct(
        public readonly string $x,
        public readonly array $y,
        public readonly ?string $seriesBy = null,
        public readonly ?string $pointName = null,
        public readonly ?string $size = null,
    ) {}

    /**
     * @return list<string>
     */
    public function all(): array
    {
        return array_values(array_filter([$this->x, ...$this->y, $this->seriesBy, $this->pointName, $this->size], filled(...)));
    }
}

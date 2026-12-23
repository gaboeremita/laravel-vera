<?php

namespace App\DTOs;

use Illuminate\Support\Arr;
use Illuminate\Support\Str;

/**
 * A table of data, such as the result of a query.
 */
class DataTable
{
    /**
     * @param  list<string>  $columns
     * @param  list<array<string, mixed>>  $rows
     * @param  bool  $isTruncated  whether the data had more rows than these
     * @param  array<string, mixed>  $about  what its source says about it, such as the query behind it
     */
    public function __construct(
        public readonly array $columns,
        public readonly array $rows,
        public readonly bool $isTruncated,
        public readonly array $about = [],
    ) {}

    /**
     * Reads a JSON object with `columns`, `rows` and optionally `truncated`; any other text is no table.
     * The rest of the object is what its source says about it.
     */
    public static function fromJson(string $json): ?self
    {
        $data = json_decode($json, true);

        if (! is_array($data['columns'] ?? null) || ! is_array($data['rows'] ?? null)) {
            return null;
        }

        return new self($data['columns'], $data['rows'], $data['truncated'] ?? false, Arr::except($data, ['columns', 'rows', 'truncated']));
    }

    /**
     * The id a tool gives its result when it is a table, so a chart can be drawn from it.
     *
     * @return array{resultId?: string}
     */
    public static function idOf(string $json): array
    {
        return self::fromJson($json) === null ? [] : ['resultId' => Str::lower(Str::random(6))];
    }

    /**
     * Makes a table from rows that list their values in the order of the columns. An empty text is a blank.
     *
     * @param  list<string>  $columns
     * @param  list<list<mixed>>  $rows
     */
    public static function fromLists(array $columns, array $rows): self
    {
        $values = fn (array $row): array => array_map(fn (mixed $value) => $value === '' ? null : $value, $row);

        return new self($columns, array_map(fn (array $row) => array_combine($columns, $values($row)), $rows), false);
    }

    /**
     * The table as lines of values separated by commas, cut after the last row
     * that fits, with a note that says what is missing.
     */
    public function toText(int $characters): string
    {
        $text = self::line($this->columns);
        $shown = 0;

        foreach ($this->rows as $row) {
            $line = self::line(array_map(fn (string $column) => $row[$column] ?? null, $this->columns));

            if (mb_strlen($text) + mb_strlen($line) > $characters) {
                break;
            }

            $text .= $line;
            $shown++;
        }

        $total = count($this->rows);

        return trim($text
            .($shown < $total ? "\nThese are the first {$shown} of {$total} rows. A program can load all of them by the resultId." : '')
            .($this->isTruncated ? "\nThe tool cut its result after {$total} rows, and more match." : ''));
    }

    /**
     * @param  list<mixed>  $values
     */
    private static function line(array $values): string
    {
        $file = fopen('php://memory', 'r+');
        fputcsv($file, array_map(fn (mixed $value) => is_string($value) || $value === null ? $value : json_encode($value), $values), escape: '');
        rewind($file);

        return stream_get_contents($file);
    }

    /**
     * Whether a column has values and all of them are numbers. Databases may send theirs as text.
     */
    public function isNumeric(string $column): bool
    {
        $values = $this->values($column);

        return $values !== [] && array_all($values, fn (mixed $value) => is_numeric($value));
    }

    /**
     * The values of a column, without its blanks.
     *
     * @return list<mixed>
     */
    public function values(string $column): array
    {
        return array_values(array_filter(array_column($this->rows, $column), fn (mixed $value) => $value !== null));
    }
}

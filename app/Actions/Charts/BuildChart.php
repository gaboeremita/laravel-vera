<?php

namespace App\Actions\Charts;

use App\DTOs\ChartColumns;
use App\DTOs\DataTable;
use App\Enums\ChartType;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Turns a table into what a chart draws: its series, and its points with one
 * value for each of them. What can't be drawn truthfully is refused, with how to correct it.
 */
class BuildChart
{
    /**
     * @return array{series: list<string>, points: list<array{x: mixed, y: list<?float>, name?: mixed, size?: ?float, isTotal?: bool}>}
     *
     * @throws RuntimeException
     */
    public function handle(DataTable $table, ChartType $type, ChartColumns $columns): array
    {
        $this->requireColumns($table, $type, $columns);
        $this->requireOneRowForEachPoint($table, $type, $columns);
        if ($type === ChartType::Sankey) {
            $this->requireOneDirection($table, $columns);
        }

        $series = $columns->seriesBy === null
            ? collect($columns->y)
            : collect(array_column($table->rows, $columns->seriesBy))->unique(strict: true)->values();

        $points = $this->points($table, $type, $columns, $series);
        if ($type === ChartType::Funnel) {
            $points = $this->narrowing($points);
        }
        if ($type === ChartType::Waterfall) {
            $points = $this->withTotals($points, $table, $columns);
        }

        return [
            'series' => $series->map(fn (mixed $name) => (string) ($name ?? 'None'))->all(),
            'points' => $points->values()->all(),
        ];
    }

    private function requireColumns(DataTable $table, ChartType $type, ChartColumns $columns): void
    {
        if ($table->isTruncated) {
            throw new RuntimeException(__('tools.show_chart.truncated'));
        }

        $missing = array_diff($columns->all(), $table->columns);
        if ($missing !== []) {
            throw new RuntimeException(__('tools.show_chart.missing_columns', ['missing' => implode(', ', $missing), 'columns' => implode(', ', $table->columns)]));
        }

        $measures = array_filter([...$columns->y, $columns->size, $type->placesDots() ? $columns->x : null], filled(...));
        $notNumeric = array_filter($measures, fn (string $column) => ! $table->isNumeric($column));
        if ($notNumeric !== []) {
            throw new RuntimeException(__('tools.show_chart.not_numeric', ['columns' => implode(', ', $notNumeric)]));
        }

        if (count($columns->y) > 1 && ($columns->seriesBy !== null || $columns->size !== null || $columns->totals !== null || $type->drawsParts())) {
            throw new RuntimeException(__('tools.show_chart.one_value_column'));
        }

        $sizes = array_filter([$columns->size, $type->drawsParts() ? $columns->y[0] : null], filled(...));
        $negative = array_filter($sizes, fn (string $column) => min($table->values($column)) < 0);
        if ($negative !== []) {
            throw new RuntimeException(__('tools.show_chart.negative', ['columns' => implode(', ', $negative)]));
        }
    }

    private function requireOneRowForEachPoint(DataTable $table, ChartType $type, ChartColumns $columns): void
    {
        if ($type->placesDots()) {
            return;
        }

        $points = array_map(fn (array $row) => json_encode([$row[$columns->x], $columns->seriesBy === null ? null : $row[$columns->seriesBy]]), $table->rows);
        if (count($points) > count(array_unique($points))) {
            throw new RuntimeException(__('tools.show_chart.repeated_points', ['x' => $columns->x]));
        }
    }

    /**
     * A sankey is laid out from its first names to its last, which takes flows that never come back to where they started.
     */
    private function requireOneDirection(DataTable $table, ChartColumns $columns): void
    {
        $flows = collect($table->rows)->map(fn (array $row) => ['from' => (string) $row[$columns->x], 'to' => (string) $row[$columns->seriesBy]]);

        while ($flows->isNotEmpty()) {
            $onward = $flows->whereIn('to', $flows->pluck('from'));
            if ($onward->count() === $flows->count()) {
                throw new RuntimeException(__('tools.show_chart.circular_flow', ['names' => $flows->pluck('from')->unique()->implode(', ')]));
            }
            $flows = $onward;
        }
    }

    /**
     * Each step of a funnel holds what is left of the one before, so its largest figure comes first.
     *
     * @param  Collection<array-key, array{x: mixed, y: list<?float>}>  $steps
     * @return Collection<array-key, array{x: mixed, y: list<?float>}>
     */
    private function narrowing(Collection $steps): Collection
    {
        if ($steps->unique('y.0')->count() === 1) {
            throw new RuntimeException(__('tools.show_chart.flat_funnel'));
        }

        return $steps->sortByDesc('y.0');
    }

    /**
     * Marks the totals of a waterfall. The steps have to lead from each total to the next, give or take their rounding.
     *
     * @param  Collection<array-key, array{x: mixed, y: list<?float>}>  $points
     * @return Collection<array-key, array{x: mixed, y: list<?float>, isTotal: bool}>
     */
    private function withTotals(Collection $points, DataTable $table, ChartColumns $columns): Collection
    {
        $marked = $points->values()->map(fn (array $point, int $row) => [...$point, 'isTotal' => filter_var($table->rows[$row][$columns->totals], FILTER_VALIDATE_BOOL)]);
        if ($marked->count() < 3 || ! $marked->first()['isTotal'] || ! $marked->last()['isTotal']) {
            throw new RuntimeException(__('tools.show_chart.waterfall_ends', ['column' => $columns->totals]));
        }

        $decimals = max(array_map(fn (mixed $value) => strlen(Str::after((string) $value, '.')) * (int) str_contains((string) $value, '.'), $table->values($columns->y[0])));
        $rounding = $marked->count() * 10 ** -$decimals;
        $reached = $marked->first()['y'][0];
        foreach ($marked->skip(1) as ['x' => $name, 'y' => [$amount], 'isTotal' => $isTotal]) {
            if ($isTotal && abs($reached - $amount) > $rounding) {
                throw new RuntimeException(__('tools.show_chart.waterfall_gap', ['total' => $name, 'amount' => $amount, 'reached' => round($reached, $decimals)]));
            }
            $reached = $isTotal ? $amount : $reached + $amount;
        }

        return $marked;
    }

    /**
     * @param  Collection<int, mixed>  $series
     * @return Collection<array-key, array{x: mixed, y: list<?float>, name?: mixed, size?: ?float}>
     */
    private function points(DataTable $table, ChartType $type, ChartColumns $columns, Collection $series): Collection
    {
        $valuesOf = fn (array $row): array => $columns->seriesBy === null
            ? array_map(fn (string $column) => $this->number($row[$column]), $columns->y)
            : $series->map(fn (mixed $name) => $row[$columns->seriesBy] === $name ? $this->number($row[$columns->y[0]]) : null)->all();

        if ($type->placesDots()) {
            return collect($table->rows)->map(fn (array $row) => [
                'x' => $this->number($row[$columns->x]),
                'y' => $valuesOf($row),
                ...($columns->pointName === null ? [] : ['name' => $row[$columns->pointName]]),
                ...($columns->size === null ? [] : ['size' => $this->number($row[$columns->size])]),
            ]);
        }

        return collect($table->rows)
            ->groupBy(fn (array $row) => (string) $row[$columns->x])
            ->map(fn (Collection $sameX) => ['x' => $sameX[0][$columns->x], 'y' => $this->merge($sameX->map($valuesOf))]);
    }

    /**
     * @param  Collection<int, list<?float>>  $rowsOfValues
     * @return list<?float>
     */
    private function merge(Collection $rowsOfValues): array
    {
        return $rowsOfValues->reduce(
            fn (array $merged, array $values) => array_map(fn (?float $known, ?float $value) => $known ?? $value, $merged, $values),
            $rowsOfValues->first(),
        );
    }

    private function number(mixed $value): ?float
    {
        return $value === null ? null : (float) $value;
    }
}

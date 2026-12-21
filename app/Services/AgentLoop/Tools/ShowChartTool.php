<?php

namespace App\Services\AgentLoop\Tools;

use App\Actions\Charts\BuildChart;
use App\Contracts\AgentTool;
use App\DTOs\ChartColumns;
use App\DTOs\DataTable;
use App\Enums\ChartType;
use App\Models\Conversations\Conversation;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use RuntimeException;

/**
 * Shows a chart in the reply. Its figures come from a table another tool
 * returned in this conversation, so the model never copies them, or from the
 * model itself when no tool returned them, which the chart then says.
 */
class ShowChartTool implements AgentTool
{
    public function __construct(
        private readonly BuildChart $buildChart,
        private readonly Conversation $conversation,
    ) {}

    public function name(): string
    {
        return 'show_chart';
    }

    public function description(): string
    {
        return __('tools.show_chart.description');
    }

    public function parameters(): array
    {
        $text = fn (string $argument): array => ['type' => 'string', 'description' => __("tools.show_chart.{$argument}")];
        $names = fn (string $argument): array => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => __("tools.show_chart.{$argument}")];
        $choice = fn (string $argument): array => ['type' => 'boolean', 'description' => __("tools.show_chart.{$argument}")];

        return [
            'type' => 'object',
            'properties' => [
                'result_id' => $text('result_id'),
                'figures' => [
                    'type' => 'object',
                    'description' => __('tools.show_chart.figures'),
                    'properties' => [
                        'columns' => $names('columns'),
                        'rows' => ['type' => 'array', 'items' => ['type' => 'array', 'items' => ['type' => 'string']], 'description' => __('tools.show_chart.rows')],
                    ],
                    'required' => ['columns', 'rows'],
                ],
                'type' => [...$text('type'), 'enum' => array_column(ChartType::cases(), 'value')],
                'title' => $text('title'),
                'x' => $text('x'),
                'y' => $names('y'),
                'unit' => $text('unit'),
                'series_by' => $text('series_by'),
                'point_name' => $text('point_name'),
                'size' => $text('size'),
                'lines' => $names('lines'),
                'right_axis' => $names('right_axis'),
                'right_unit' => $text('right_unit'),
                'reference_value' => ['type' => 'number', 'description' => __('tools.show_chart.reference_value')],
                'reference_label' => $text('reference_label'),
                'show_values' => $choice('show_values'),
                'stacked' => $choice('stacked'),
                'horizontal' => $choice('horizontal'),
            ],
            'required' => ['type', 'title', 'x', 'y'],
        ];
    }

    /**
     * @return array{chart: array<string, mixed>, shown: string, leftOut?: string, sumOfFiguresShown?: array<string, float>}
     */
    public function handle(array $arguments): array
    {
        $given = array_filter($arguments, fn (mixed $value) => filled($value) && $value !== false);
        $this->validate($given);

        $type = ChartType::from($given['type']);
        $this->requireOptionsOf($type, $given);
        $arguments = Arr::except($given, [...$type->optionsOfOtherTypes(), ...(isset($given['result_id']) ? ['figures'] : [])]);

        $chart = $this->buildChart->handle($this->table($arguments), $type, new ChartColumns(
            x: $arguments['x'],
            y: $arguments['y'],
            seriesBy: $arguments['series_by'] ?? null,
            pointName: $arguments['point_name'] ?? null,
            size: $arguments['size'] ?? null,
        ));
        $arguments = $this->withFittingScales($chart['series'], $arguments);
        $leftOut = array_keys(array_diff_key($given, $arguments));
        $sums = $type->addsUp() ? $this->sums($chart, $arguments) : [];

        return [
            'chart' => [
                'type' => $arguments['type'],
                'title' => $arguments['title'],
                'x' => $arguments['x'],
                'value' => $arguments['y'][0],
                'unit' => $arguments['unit'] ?? null,
                'seriesBy' => $arguments['series_by'] ?? null,
                'size' => $arguments['size'] ?? null,
                'lines' => $arguments['lines'] ?? [],
                'rightAxis' => $arguments['right_axis'] ?? [],
                'rightUnit' => $arguments['right_unit'] ?? null,
                'reference' => isset($arguments['reference_value']) ? ['value' => (float) $arguments['reference_value'], 'label' => $arguments['reference_label']] : null,
                'showsValues' => $arguments['show_values'] ?? false,
                'isStacked' => $arguments['stacked'] ?? false,
                'isHorizontal' => $arguments['horizontal'] ?? false,
                'hasEnteredFigures' => isset($arguments['figures']),
                ...$chart,
            ],
            'shown' => __('tools.show_chart.shown'),
            ...($leftOut === [] ? [] : ['leftOut' => __('tools.show_chart.left_out', ['options' => implode(', ', $leftOut)])]),
            ...($sums === [] ? [] : ['sumOfFiguresShown' => $sums]),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function validate(array $arguments): void
    {
        $validator = Validator::make($arguments, [
            'result_id' => ['required_without:figures', 'string'],
            'figures' => ['array:columns,rows'],
            'figures.columns' => ['required_with:figures', 'list'],
            'figures.columns.*' => ['required', 'string', 'distinct'],
            'figures.rows' => ['required_with:figures', 'list'],
            'figures.rows.*' => ['list', 'size:'.count(Arr::wrap(data_get($arguments, 'figures.columns')))],
            'type' => ['required', Rule::enum(ChartType::class)],
            'title' => ['required', 'string'],
            'x' => ['required', 'string'],
            'y' => ['required', 'list'],
            'y.*' => ['required', 'string', 'distinct'],
            'unit' => ['string'],
            'series_by' => ['string'],
            'point_name' => ['string'],
            'size' => ['string'],
            'lines' => ['list'],
            'lines.*' => ['string'],
            'right_axis' => ['list'],
            'right_axis.*' => ['string'],
            'right_unit' => ['string'],
            'reference_value' => ['numeric', 'required_with:reference_label'],
            'reference_label' => ['string', 'required_with:reference_value'],
            'show_values' => ['boolean'],
            'stacked' => ['boolean'],
            'horizontal' => ['boolean'],
        ]);
        if ($validator->fails()) {
            throw new RuntimeException(implode(' ', $validator->errors()->all()));
        }
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function requireOptionsOf(ChartType $type, array $arguments): void
    {
        $missing = array_diff($type->requiredOptions(), array_keys($arguments));
        if ($missing !== []) {
            throw new RuntimeException(__('tools.show_chart.missing_options', ['type' => $type->value, 'options' => implode(', ', $missing)]));
        }
    }

    /**
     * Series of one column share its unit, so they can go without a second scale
     * that doesn't split them. With several columns it may be what tells two
     * units apart, so there it has to be right.
     *
     * @param  list<string>  $series
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function withFittingScales(array $series, array $arguments): array
    {
        $rightAxis = $arguments['right_axis'] ?? [];
        $splitsSeries = array_diff($rightAxis, $series) === [] && array_diff($series, $rightAxis) !== [];
        if (! $splitsSeries && count($arguments['y']) === 1) {
            $arguments = Arr::except($arguments, ['right_axis', 'right_unit']);
        }

        $this->requireSeries($series, $arguments);

        return isset($arguments['right_axis']) ? Arr::except($arguments, 'horizontal') : $arguments;
    }

    /**
     * The sum of each series, except percentages, whose sum means nothing.
     *
     * @param  array{series: list<string>, points: list<array{x: mixed, y: list<?float>}>}  $chart
     * @param  array<string, mixed>  $arguments
     * @return array<string, float>
     */
    private function sums(array $chart, array $arguments): array
    {
        $sums = [];
        foreach ($chart['series'] as $index => $name) {
            $unit = $arguments[in_array($name, $arguments['right_axis'] ?? [], true) ? 'right_unit' : 'unit'] ?? null;
            if ($unit !== '%') {
                $sums[$name] = round(collect($chart['points'])->sum("y.{$index}"), 6);
            }
        }

        return $sums;
    }

    /**
     * @param  list<string>  $series
     * @param  array<string, mixed>  $arguments
     */
    private function requireSeries(array $series, array $arguments): void
    {
        $unknown = array_diff([...$arguments['lines'] ?? [], ...$arguments['right_axis'] ?? []], $series);
        if ($unknown !== []) {
            throw new RuntimeException(__('tools.show_chart.unknown_series', ['names' => implode(', ', $unknown), 'series' => implode(', ', $series)]));
        }

        if (array_diff($series, $arguments['right_axis'] ?? []) === []) {
            throw new RuntimeException(__('tools.show_chart.empty_left_axis'));
        }
    }

    /**
     * @param  array<string, mixed>  $arguments
     */
    private function table(array $arguments): DataTable
    {
        return isset($arguments['figures'])
            ? DataTable::fromLists($arguments['figures']['columns'], $arguments['figures']['rows'])
            : $this->returnedTable($arguments['result_id']);
    }

    private function returnedTable(string $resultId): DataTable
    {
        $wanted = [['result' => ['resultId' => $resultId]]];
        $toolCalls = $this->conversation->messages()->where('role', 'tool_call')->whereJsonContains('tool_calls', $wanted)->first()?->tool_calls
            ?? $this->conversation->subagents()->whereJsonContains('subagents.tool_calls', $wanted)->first()?->tool_calls;

        return DataTable::fromJson(collect($toolCalls)->firstWhere('result.resultId', $resultId)['result']['result'] ?? '')
            ?? throw new RuntimeException(__('tools.show_chart.unknown_result', ['id' => $resultId]));
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}

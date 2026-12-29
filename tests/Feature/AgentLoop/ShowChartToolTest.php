<?php

use App\Actions\Charts\BuildChart;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Subagent;
use App\Services\AgentLoop\Tools\ShowChartTool;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function storeTable(Conversation $conversation, array $rows, bool $truncated = false): void
{
    $conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [[
        'id' => 'call_1',
        'name' => 'run_query',
        'arguments' => [],
        'result' => ['resultId' => 'abc123', 'result' => json_encode(['columns' => array_keys($rows[0]), 'rows' => $rows, 'truncated' => $truncated])],
        'error' => null,
    ]]]);
}

beforeEach(function () {
    [, , $this->conversation] = setUpAgentAssistant();
    $this->showChart = fn (array $arguments) => (new ShowChartTool(new BuildChart, $this->conversation))
        ->handle(['result_id' => 'abc123', 'type' => 'bar', 'title' => 'Sales', 'x' => 'month', 'y' => ['sales'], ...$arguments]);
});

it('draws the figures of the result it names', function (array $rows, array $arguments, array $series, array $points) {
    storeTable($this->conversation, $rows);

    expect(($this->showChart)($arguments)['chart'])->toMatchArray(['series' => $series, 'points' => $points]);
})->with([
    'a series for each column, with numbers sent as text' => [
        [['month' => 'Jan', 'sales' => '10.50', 'cost' => 4], ['month' => 'Feb', 'sales' => '12', 'cost' => null]],
        ['y' => ['sales', 'cost']],
        ['sales', 'cost'],
        [['x' => 'Jan', 'y' => [10.5, 4.0]], ['x' => 'Feb', 'y' => [12.0, null]]],
    ],
    'a series for each value of a column, with a gap where one has no row' => [
        [['month' => 'Jan', 'region' => 'Europe', 'sales' => 1], ['month' => 'Jan', 'region' => 'Pacific', 'sales' => 2], ['month' => 'Feb', 'region' => 'Pacific', 'sales' => 3]],
        ['series_by' => 'region'],
        ['Europe', 'Pacific'],
        [['x' => 'Jan', 'y' => [1.0, 2.0]], ['x' => 'Feb', 'y' => [null, 3.0]]],
    ],
    'a scatter keeps every point and its name' => [
        [['price' => 5, 'sales' => 1, 'product' => 'Cap'], ['price' => 5, 'sales' => 2, 'product' => 'Socks']],
        ['type' => 'scatter', 'x' => 'price', 'point_name' => 'product'],
        ['sales'],
        [['x' => 5.0, 'y' => [1.0], 'name' => 'Cap'], ['x' => 5.0, 'y' => [2.0], 'name' => 'Socks']],
    ],
    'a sankey whose flows pass through a middle step' => [
        [['from' => 'Europe', 'to' => 'Online', 'sales' => 1], ['from' => 'Online', 'to' => 'Bikes', 'sales' => 1]],
        ['type' => 'sankey', 'x' => 'from', 'series_by' => 'to'],
        ['Online', 'Bikes'],
        [['x' => 'Europe', 'y' => [1.0, null]], ['x' => 'Online', 'y' => [null, 1.0]]],
    ],
    'a funnel from its largest step to its smallest' => [
        [['month' => 'Placed', 'sales' => 9], ['month' => 'Paid', 'sales' => 2], ['month' => 'Shipped', 'sales' => 5]],
        ['type' => 'funnel'],
        ['sales'],
        [['x' => 'Placed', 'y' => [9.0]], ['x' => 'Shipped', 'y' => [5.0]], ['x' => 'Paid', 'y' => [2.0]]],
    ],
]);

it('draws a table a subagent of the conversation received', function () {
    $question = $this->conversation->messages()->create(['role' => 'user', 'content' => 'How were sales?']);
    Subagent::factory()->for($question)->create(['tool_calls' => [
        ['id' => 'call_1', 'name' => 'get_current_datetime', 'arguments' => [], 'result' => ['now' => 'today'], 'error' => null],
        ['id' => 'call_2', 'name' => 'run_query', 'arguments' => [], 'result' => ['resultId' => 'abc123', 'result' => json_encode(['columns' => ['month', 'sales'], 'rows' => [['month' => 'Jan', 'sales' => 1]], 'truncated' => false])], 'error' => null],
    ]]);

    expect(($this->showChart)([])['chart'])->toMatchArray(['points' => [['x' => 'Jan', 'y' => [1.0]]]]);
});

it('draws figures the assistant gives and marks them as entered', function () {
    $figures = ['columns' => ['month', 'sales'], 'rows' => [['Jan', '10.5'], ['Feb', '']]];

    expect(($this->showChart)(['result_id' => null, 'figures' => $figures])['chart'])->toMatchArray([
        'points' => [['x' => 'Jan', 'y' => [10.5]], ['x' => 'Feb', 'y' => [null]]],
        'hasEnteredFigures' => true,
    ]);
});

it('draws the result of a tool over figures the assistant gives', function () {
    storeTable($this->conversation, [['month' => 'Jan', 'sales' => 1]]);

    $result = ($this->showChart)(['figures' => ['columns' => ['month', 'sales'], 'rows' => [['Jan', '99']]]]);

    expect($result['chart'])->toMatchArray(['points' => [['x' => 'Jan', 'y' => [1.0]]], 'hasEnteredFigures' => false])
        ->and($result['leftOut'])->toContain('without figures,');
});

it('refuses figures whose rows do not match their columns', function () {
    $figures = ['columns' => ['month', 'sales'], 'rows' => [['Jan']]];

    expect(fn () => ($this->showChart)(['result_id' => null, 'figures' => $figures]))->toThrow(RuntimeException::class, 'must contain 2 items');
});

it('refuses a chart that would mislead', function (array $rows, bool $truncated, array $arguments, string $problem) {
    storeTable($this->conversation, $rows, $truncated);

    expect(fn () => ($this->showChart)($arguments))->toThrow(RuntimeException::class, $problem);
})->with([
    'a result cut off' => [[['month' => 'Jan', 'sales' => 1]], true, [], 'only the first rows'],
    'a column that is not there' => [[['month' => 'Jan', 'sales' => 1]], false, ['y' => ['profit']], 'no column profit'],
    'figures that are not numbers' => [[['month' => 'Jan', 'sales' => 'many']], false, [], 'hold numbers: sales'],
    'the same category twice' => [[['month' => 'Jan', 'sales' => 1], ['month' => 'Jan', 'sales' => 2]], false, [], 'Several rows have the same month'],
    'a negative slice' => [[['month' => 'Jan', 'sales' => '-1'], ['month' => 'Feb', 'sales' => null]], false, ['type' => 'pie'], 'zero or more: sales'],
    'a flow that comes back' => [[['from' => 'A', 'to' => 'B', 'sales' => 1], ['from' => 'B', 'to' => 'A', 'sales' => 1]], false, ['type' => 'sankey', 'x' => 'from', 'series_by' => 'to'], 'lead back to themselves: A, B'],
    'a funnel where nothing drops out' => [[['month' => 'Placed', 'sales' => 3], ['month' => 'Shipped', 'sales' => '3.0']], false, ['type' => 'funnel'], 'same figure'],
    'a type without what it needs' => [[['month' => 'Jan', 'sales' => 1]], false, ['type' => 'combo'], 'A combo chart also needs: lines. For a combo, the series drawn as lines.'],
    'a second scale that may hide another unit' => [[['month' => 'Jan', 'sales' => 1, 'orders' => 2]], false, ['y' => ['sales', 'orders'], 'right_axis' => ['Orders']], 'no series Orders'],
]);

it('draws the chart without the options that do not fit it', function (array $arguments, array $drawn, string $leftOut) {
    storeTable($this->conversation, [['month' => 'Jan', 'channel' => 'Online', 'sales' => 1], ['month' => 'Jan', 'channel' => 'Reseller', 'sales' => 2]]);

    $result = ($this->showChart)(['series_by' => 'channel', ...$arguments]);

    expect($result['chart'])->toMatchArray($drawn)
        ->and($result['leftOut'])->toContain("without {$leftOut},");
})->with([
    'an option of other types' => [['type' => 'line', 'point_name' => 'channel'], ['type' => 'line', 'series' => ['Online', 'Reseller']], 'point_name'],
    'a second scale that does not split its series' => [['right_axis' => ['sales'], 'horizontal' => true], ['rightAxis' => [], 'isHorizontal' => true], 'right_axis'],
    'flat bars with a second scale' => [['right_axis' => ['Online'], 'horizontal' => true], ['rightAxis' => ['Online'], 'isHorizontal' => false], 'horizontal'],
]);

it('gives the sum of each series that adds up', function (array $arguments, ?array $sums) {
    storeTable($this->conversation, [['month' => 'Jan', 'sales' => '10.1', 'margin' => 40], ['month' => 'Feb', 'sales' => '20.2', 'margin' => null]]);

    expect(($this->showChart)($arguments)['sumOfFiguresShown'] ?? null)->toBe($sums);
})->with([
    'amounts, but not percentages' => [['y' => ['sales', 'margin'], 'right_axis' => ['margin'], 'right_unit' => '%'], ['sales' => 30.3]],
    'no funnel steps' => [['type' => 'funnel'], null],
    'no dots' => [['type' => 'scatter', 'x' => 'sales', 'y' => ['sales']], null],
]);

it('only draws results of its own conversation', function () {
    storeTable(Conversation::factory()->create(), [['month' => 'Jan', 'sales' => 1]]);

    expect(fn () => ($this->showChart)([]))->toThrow(RuntimeException::class, 'No query result has the resultId "abc123"');
});

it('refuses to draw a result that is not a table', function (array $result) {
    $this->conversation->messages()->create(['role' => 'tool_call', 'tool_calls' => [['id' => 'call_1', 'name' => 'run_program', 'arguments' => [], 'result' => ['resultId' => 'abc123', ...$result], 'error' => null]]]);

    expect(fn () => ($this->showChart)([]))->toThrow(RuntimeException::class, 'Use the resultId of a table');
})->with(['a text' => [['result' => 'Closed on Sundays']], 'only printed' => [['printed' => '42']]]);

it('draws a waterfall whose steps lead from one total to the other', function () {
    storeTable($this->conversation, $rows = [
        ['step' => 'Budget', 'amount' => 100.4, 'is_total' => 'yes'],
        ['step' => 'Sales', 'amount' => -30.2, 'is_total' => 'no'],
        ['step' => 'Salaries', 'amount' => 10.1, 'is_total' => 'no'],
        ['step' => 'Actual', 'amount' => 80.4, 'is_total' => 'yes'],
    ]);
    $waterfall = ['type' => 'waterfall', 'x' => 'step', 'y' => ['amount'], 'totals' => 'is_total'];

    expect(array_column(($this->showChart)($waterfall)['chart']['points'], 'isTotal'))->toBe([true, false, false, true])
        ->and(fn () => ($this->showChart)([...$waterfall, 'result_id' => null, 'figures' => ['columns' => array_keys($rows[0]), 'rows' => array_map(array_values(...), array_map(fn (array $row) => array_map(strval(...), $row), [$rows[0], $rows[1], $rows[3]]))]]))
        ->toThrow(RuntimeException::class, 'The steps before Actual lead to 70.2');
});

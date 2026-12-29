<?php

use App\Services\LlmProviders\ToolCallArguments;

it('recovers the arguments a garbled tool call left inside another one', function (array $garbled, array $recovered) {
    expect(ToolCallArguments::fromJson(json_encode($garbled)))->toEqual($recovered);
})->with([
    'without the tag that opens a value' => [
        [
            'result_id' => "fqo255</arg_value><arg_key>series_by</arg_key>\tchannel</arg_value><arg_key>title</arg_key>\tOnline vs store sales by month, 2025",
            'title' => "Online vs reseller sales by month, 2025</arg_value><arg_key>unit</arg_key>\t\$",
            'x' => 'month',
            'y' => ['sales'],
        ],
        ['result_id' => 'fqo255', 'title' => 'Online vs reseller sales by month, 2025', 'x' => 'month', 'y' => ['sales'], 'series_by' => 'channel', 'unit' => '$'],
    ],
    'with an equals sign and quotes' => [
        [
            'result_id' => 'nhwlgd</arg_value><arg_key>series_by</arg_key>="channel"</arg_value><arg_key>title</arg_key>="Online vs reseller sales by month, 2025 (US$)"',
            'title' => 'Online vs reseller sales by month, 2025 (US$)</arg_value><arg_key>type</arg_key>="area"',
            'x' => 'month',
        ],
        ['result_id' => 'nhwlgd', 'title' => 'Online vs reseller sales by month, 2025 (US$)', 'x' => 'month', 'series_by' => 'channel', 'type' => 'area'],
    ],
    'with a list, a name broken in two and a tag missing before it' => [
        [
            'result_id' => 'fqo255',
            'title' => "Online vs store sales by month, 2025</arg_value>\nx</arg_key><arg_value>month</arg_value><arg_key>y</arg_key>\t[\"sales\"]</arg_value><arg_key>u\nnit</arg_key>\t\$",
        ],
        ['result_id' => 'fqo255', 'title' => 'Online vs store sales by month, 2025', 'x' => 'month', 'y' => ['sales'], 'unit' => '$'],
    ],
]);

it('leaves every other argument as it came', function (string $json, array $arguments) {
    expect(ToolCallArguments::fromJson($json))->toBe($arguments);
})->with([
    'plain' => ['{"title":"Sales < target","limit":5}', ['title' => 'Sales < target', 'limit' => 5]],
    'text about the tag' => ['{"text":"It ends with </arg_value> in the template."}', ['text' => 'It ends with </arg_value> in the template.']],
    'none' => ['', []],
]);

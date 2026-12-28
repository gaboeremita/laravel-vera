<?php

use App\Services\AgentLoop\ToolResultText;

it('shows the model what a tool says about its table, without what the app records', function () {
    $answer = json_encode([
        'columns' => ['month', 'sales'],
        'rows' => [['month' => '2026-01', 'sales' => '30']],
        'truncated' => false,
        'recordsTo' => '2026-01-20',
        'sql' => 'SELECT 1',
    ]);

    expect(json_decode(ToolResultText::of(['resultId' => 'abc123', 'result' => $answer, 'dataTrail' => ['startsEmpty' => true, 'requests' => []]]), true))->toBe([
        'resultId' => 'abc123',
        'result' => "month,sales\n2026-01,30",
        'about' => ['recordsTo' => '2026-01-20', 'sql' => 'SELECT 1'],
    ]);
});

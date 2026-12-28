<?php

use App\Helpers\CitedText;

it('reads a text aloud without its citations', function (string $text, string $spoken) {
    expect(CitedText::withoutCitations($text))->toBe($spoken);
})->with([
    'marks and descriptions' => ["Sales fell.[^abc123][^entry-12-ab12] Costs rose.\n\n[^abc123]: The sales table,\nMay 2026.\n[^entry-12-ab12]: The rules.", 'Sales fell. Costs rose.'],
    'a description before more text' => ["Sales fell.[^abc123]\n\n[^abc123]: The sales table.\n\nCosts rose.", "Sales fell.\n\n\n\nCosts rose."],
    'no citations' => ["Sales fell.\n\n[chart:abc123]", "Sales fell.\n\n[chart:abc123]"],
]);

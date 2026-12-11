<?php

use App\Helpers\Names;

it('matches the ways a model writes a name', function (string $written) {
    expect(Names::same('Pool Terrace', $written))->toBeTrue();
})->with(['pool-terrace', 'pool_terrace', 'POOL TERRACE', '  Pool   Terrace ']);

it('tells different names apart', function () {
    expect(Names::same('Pool Terrace', 'Pool Terraces'))->toBeFalse();
});

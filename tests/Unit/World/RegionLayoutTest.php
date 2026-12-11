<?php

use App\DTOs\World\RegionLayout;

function squareZone(string $id, float $size, ?string $parentId = null): array
{
    return ['id' => $id, 'parentId' => $parentId, 'floorId' => null, 'minY' => 0, 'maxY' => 3, 'outline' => [[0, 0], [$size, 0], [$size, $size], [0, $size]]];
}

it('places a point in the innermost zone and lists the zones around it from the outside in', function () {
    $layout = new RegionLayout(['zones' => [squareZone('booth', 2, 'studio'), squareZone('studio', 10)]]);

    $location = $layout->locate(['x' => 1, 'y' => 1, 'z' => 1]);

    expect($location['zone']['id'])->toBe('booth')
        ->and(array_column($location['zoneChain'], 'id'))->toBe(['studio', 'booth']);
});

it('ends a zone chain whose zones name each other as parent', function () {
    $layout = new RegionLayout(['zones' => [squareZone('a', 2, 'b'), squareZone('b', 2, 'a')]]);

    expect(array_column($layout->zoneChain('a'), 'id'))->toBe(['b', 'a']);
});

it('puts someone whose position is unknown in no zone and no one\'s room', function () {
    $layout = new RegionLayout(['zones' => [squareZone('studio', 10)]]);
    $point = ['x' => 1, 'y' => 1, 'z' => 1];

    expect($layout->locate(null))->toBe(['floor' => null, 'zone' => null, 'zoneChain' => []])
        ->and($layout->sharesRoom(null, $point))->toBeFalse()
        ->and($layout->residentIdsInRoom(null, [7 => $point]))->toBe([]);
});

it('lets people outside every zone see each other only within sight', function (float $x, bool $shares) {
    $layout = new RegionLayout([]);

    expect($layout->sharesRoom(['x' => 0, 'y' => 0, 'z' => 0], ['x' => $x, 'y' => 0, 'z' => 0]))->toBe($shares);
})->with([[10, true], [10.1, false]]);

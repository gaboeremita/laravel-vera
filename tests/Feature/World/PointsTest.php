<?php

use App\Helpers\Points;
use Illuminate\Support\Facades\Validator;

it('accepts a point only with its three numbers', function (mixed $point, bool $accepted) {
    expect(Validator::make(['position' => $point], Points::rules('position'))->passes())->toBe($accepted);
})->with([
    'complete' => [['x' => 1, 'y' => 0, 'z' => -2.5], true],
    'missing an axis' => [['x' => 1, 'y' => 0], false],
    'an extra key' => [['x' => 1, 'y' => 0, 'z' => 2, 'w' => 3], false],
    'an axis without a number' => [['x' => 1, 'y' => 0, 'z' => 'far'], false],
    'empty' => [[], false],
    'null' => [null, false],
]);

it('lets an optional point be left out but not be incomplete', function (array $data, bool $accepted) {
    expect(Validator::make($data, Points::rules('position', 'nullable'))->passes())->toBe($accepted);
})->with([
    'left out' => [[], true],
    'null' => [['position' => null], true],
    'empty' => [['position' => []], false],
    'missing an axis' => [['position' => ['x' => 1]], false],
]);

it('checks each point of a list', function () {
    $complete = ['x' => 0, 'y' => 0, 'z' => 0];

    expect(Validator::make(['points' => [4 => $complete]], Points::rules('points.*'))->passes())->toBeTrue()
        ->and(Validator::make(['points' => [4 => $complete, 5 => ['x' => 1]]], Points::rules('points.*'))->errors()->keys())->toBe(['points.5']);
});

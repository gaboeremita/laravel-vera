<?php

namespace App\Helpers;

/**
 * Points in a region, each with its x, y and z in meters.
 */
class Points
{
    /**
     * How far apart two points are, in meters.
     *
     * @param  array{x: float, y: float, z: float}  $a
     * @param  array{x: float, y: float, z: float}  $b
     */
    public static function distance(array $a, array $b): float
    {
        return sqrt(($a['x'] - $b['x']) ** 2 + ($a['y'] - $b['y']) ** 2 + ($a['z'] - $b['z']) ** 2);
    }
}

<?php

namespace App\Enums;

enum ChartType: string
{
    case Line = 'line';
    case Bar = 'bar';
    case Area = 'area';
    case Combo = 'combo';
    case Waterfall = 'waterfall';
    case Scatter = 'scatter';
    case Bubble = 'bubble';
    case Pie = 'pie';
    case Donut = 'donut';
    case Funnel = 'funnel';
    case Treemap = 'treemap';
    case Sunburst = 'sunburst';
    case Radar = 'radar';
    case RadialBar = 'radial_bar';
    case Sankey = 'sankey';

    /**
     * The optional arguments of the show_chart tool that this type draws.
     *
     * @return list<string>
     */
    public function options(): array
    {
        $secondScale = ['right_axis', 'right_unit'];
        $reference = ['reference_value', 'reference_label'];

        return match ($this) {
            self::Line => ['series_by', ...$secondScale, ...$reference],
            self::Bar => ['series_by', 'stacked', 'horizontal', ...$secondScale, ...$reference],
            self::Area => ['series_by', 'stacked', ...$secondScale, ...$reference],
            self::Combo => ['series_by', 'stacked', 'lines', ...$secondScale, ...$reference],
            self::Waterfall => ['totals'],
            self::Scatter => ['series_by', 'point_name', ...$reference],
            self::Bubble => ['series_by', 'point_name', 'size', ...$reference],
            self::RadialBar => $reference,
            self::Treemap, self::Sunburst, self::Sankey, self::Radar => ['series_by'],
            self::Pie, self::Donut, self::Funnel => [],
        };
    }

    /**
     * @return list<string>
     */
    public function optionsOfOtherTypes(): array
    {
        $everyOption = array_merge(...array_map(fn (self $type) => $type->options(), self::cases()));

        return array_values(array_diff(array_unique($everyOption), $this->options()));
    }

    /**
     * @return list<string>
     */
    public function requiredOptions(): array
    {
        return match ($this) {
            self::Combo => ['lines'],
            self::Waterfall => ['totals'],
            self::Bubble => ['size'],
            self::Sunburst, self::Sankey => ['series_by'],
            default => [],
        };
    }

    /**
     * Whether the chart places each row by two measures, so several rows can share an x.
     */
    public function placesDots(): bool
    {
        return in_array($this, [self::Scatter, self::Bubble]);
    }

    /**
     * Whether the points of a series add up to a total. The steps of a funnel
     * contain each other, the totals of a waterfall contain its steps, and the
     * scores of a radar measure different things.
     */
    public function addsUp(): bool
    {
        return ! $this->placesDots() && ! in_array($this, [self::Waterfall, self::Funnel, self::Radar]);
    }

    /**
     * Whether the size of each mark is its share of a whole or of a goal.
     */
    public function drawsParts(): bool
    {
        return in_array($this, [self::Pie, self::Donut, self::Funnel, self::Treemap, self::Sunburst, self::RadialBar, self::Sankey]);
    }
}

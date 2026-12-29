<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Agent tools
    |--------------------------------------------------------------------------
    |
    | What each tool tells the model about itself: when to call it and what its
    | arguments mean.
    |
    */

    'ask_user' => [
        'description' => <<<'TEXT'
            Every question you need the user to answer goes through this tool, which puts it on a card. Each question has a field for their own answer, and shows the options you suggest, if any. The card ends your turn, and their answers arrive as their next message.

            Before a task, look up in your tools which details it needs, such as the fields of the record to create, then ask at once for all the ones the user has yet to give. The choices are the user's, and you make one only when they hand it to you. A proposal they denied or cancelled is finished, and a new request starts from zero. Once you have every detail, do the work.

            After a task, use it when one decision comes next.

            Questions for planning a workshop:
            - "What is it called?", answer_type text
            - "When does it run?", answer_type date_range, options "3 to 5 May 2027" and "10 to 12 May 2027"
            - "How many people can join?", answer_type number, unit "people", options "20 people" and "50 people"
            - "Who is it for?", answer_type text, options "New staff" and "Managers"
            TEXT,
        'message' => 'A sentence or two that introduces the questions or, after a task, your complete answer. It takes the place of any text you write next to this call. When your instructions ask for an emotion or pose tag, it goes at its start.',
        'next_step' => "True after finished work, to show one question's options as buttons.",
        'questions' => 'One question for each detail.',
        'decision' => 'The one thing this question decides, such as percentage, customers or period.',
        'question' => 'A short question about that detail.',
        'answer_type' => 'What the question asks for: date_range for when something runs or how long it lasts, date for a single day, number for an amount, quantity or percentage, text for anything else.',
        'unit' => 'What a number measures, such as % or units.',
        'options' => 'Actual values you can suggest for that detail, your recommendation first, each a complete answer in itself. The field for their own answer already covers everything else, so leave this out when only the user knows the value, such as a name. A next step needs at least one.',
        'label' => 'The answer in a few words, as the user would say it.',
        'option_description' => 'What choosing this means, in one sentence.',
        'multiple' => 'Whether the user can pick several options.',
        'missing_answer_type' => 'Every question needs its answer_type. :types',
        'undated_options' => 'Every option of a date question is an actual date or period, such as 1 January 2027. Replace: :options.',
    ],

    'show_chart' => [
        'description' => <<<'TEXT'
            Shows the user a chart, drawn from a query result you already have or from figures you give. Use it when the pattern in the figures matters, such as a trend, a ranking or a comparison between groups. One or two figures, or figures that are all the same, read better as text.

            Give one row for each point, sorted into the order to draw them: dates from first to last, steps as they happen, and a ranking from the largest. Write names and dates as they should read in the chart, such as "Online sales" and "Jan 2025".

            When a tool or a program returns the data, shape and sort it there and pass that result's resultId, so the chart takes its figures from the source. When the figures are in the conversation, or you worked them out from it, pass them in figures. Every figure comes from the user or from a tool; ask the user for any that is missing.

            The user sees the chart with a table of its figures. In your reply, call it "the chart" and say what it shows. In a long reply, place each chart next to the text about it, with the line its result gives you.
            TEXT,
        'result_id' => 'The resultId of the query or program result to draw. Use it whenever a tool returned the data.',
        'figures' => 'The table to draw, for figures that no tool result holds, such as ones the user wrote.',
        'columns' => 'The names of the columns, as x, y and the other options refer to them.',
        'rows' => 'The rows, each with one value for every column, in the same order. Write numbers with digits and a decimal point alone, such as 1200.5, and leave a value that is unknown empty.',
        'type' => <<<'TEXT'
            - line: a trend over time
            - area: a trend over time as a filled shape, or with stacked, how its parts add up
            - bar: a ranking or a comparison
            - combo: bars with lines over them, such as sales with their target
            - waterfall: the steps that lead from one total to another, such as from the budgeted profit to the actual one
            - scatter: how two measures relate
            - bubble: a scatter whose dots grow with a third measure
            - pie, donut: how a total splits into parts
            - funnel: how many remain after each step of a process, when some drop out on the way
            - treemap: how a total splits into many parts, grouped with series_by
            - sunburst: a total split into groups, and each group into its parts
            - radar: several scores of a few things, with one row for each score
            - radial_bar: progress towards a goal, given as reference_value
            - sankey: amounts that flow from one group to another
            TEXT,
        'title' => 'What the chart shows, with its period and filters, such as "Online sales by month, 2025".',
        'x' => 'The column with the dates, categories, parts or steps. For a scatter or bubble, a measure. For a sankey, where each amount comes from.',
        'y' => 'The columns with the figures, one for each series. A pie, donut, funnel, treemap, sunburst, radial_bar, sankey or bubble takes one.',
        'unit' => 'The unit of the figures, such as $, % or units. With %, 12.5 means 12.5%.',
        'series_by' => 'A column whose values each become a series, such as region, when every row has one figure for one of them. It needs a single y column. For a treemap or sunburst, the group of each part. For a sankey, where each amount goes.',
        'point_name' => 'For a scatter or bubble, the column that names each dot, such as product.',
        'size' => 'For a bubble, the column with the measure that sets the size of each dot.',
        'totals' => 'For a waterfall, the column that says yes on each row that is a total and no on each step. The first and the last row are totals, and each step holds how much it adds or, below zero, takes away.',
        'lines' => 'For a combo, the series drawn as lines. The rest are bars.',
        'right_axis' => 'The series measured on a second scale, at the right, when their unit differs from the rest.',
        'right_unit' => 'The unit of the second scale.',
        'reference_value' => 'A figure to compare against, such as a target or an average, drawn as a line across the chart. Take it from the user or from a tool result. For a radial_bar, the goal that fills the ring.',
        'reference_label' => 'What the reference is, such as "Target".',
        'show_values' => 'Whether the figures are printed on a chart with axes, for when there are few of them. Stacked bars and areas print their total. Charts without axes always print theirs.',
        'stacked' => 'Whether bars or areas stack into a total.',
        'horizontal' => 'Whether the bars lie flat, for rankings and long names.',
        'shown' => 'The user sees the chart, with a table of its figures. Call it "the chart" in your reply. To place it next to the text about it, write [chart::id] alone on a line there, exactly like that. Without that line, it appears below the reply.',
        'left_out' => 'This chart is drawn without :options, which it has no use for. The chart is complete as it is.',
        'waterfall_ends' => 'A waterfall starts and ends with a total, with at least one step between them. Say yes in :column on the first and the last row.',
        'waterfall_gap' => 'The steps before :total lead to :reached, and its figure is :amount. Add the missing step, or pass figures that are less rounded.',
        'unknown_result' => 'No query result has the resultId ":id". Use the resultId of a table in this conversation, or run the query again.',
        'truncated' => 'That result holds only the first rows of the data. Group or filter the query so that every row comes back, then draw that result.',
        'missing_columns' => 'The table has no column :missing. Its columns are: :columns.',
        'not_numeric' => 'These columns have to hold numbers: :columns.',
        'one_value_column' => 'With series_by or size, or in a chart of parts, y takes a single column.',
        'negative' => 'These columns set how big each mark is, so their figures have to be zero or more: :columns. Show negative figures as bars.',
        'repeated_points' => 'Several rows have the same :x. Give one row for each, or name the column that tells them apart in series_by.',
        'circular_flow' => 'A sankey flows in one direction, and these lead back to themselves: :names. Give the two ends of a flow different names, such as "Stock in" and "Stock out".',
        'flat_funnel' => 'Every step of this funnel has the same figure. Tell the user in a sentence that everything reaches the last step.',
        'missing_options' => 'A :type chart also needs: :options',
        'unknown_series' => 'The chart has no series :names. Its series are: :series.',
        'empty_left_axis' => 'Keep at least one series on the main scale, and put only those of the other unit in right_axis.',
    ],
];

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
        'message' => 'A sentence or two that introduces the questions or, after a task, your complete answer.',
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

];

<?php

namespace App\Services\AgentLoop\Tools;

use App\Contracts\AgentTool;
use App\Contracts\EndsTurn;
use App\Enums\AnswerType;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use RuntimeException;

/**
 * Asks the user questions, which the chat shows as a card. The reply carries
 * the questions as text too, so the history, the long-term memory and a spoken
 * reply have them.
 */
class AskUserTool implements AgentTool, EndsTurn
{
    private ?string $closingReply = null;

    public function name(): string
    {
        return 'ask_user';
    }

    public function description(): string
    {
        return __('tools.ask_user.description');
    }

    public function parameters(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'message' => ['type' => 'string', 'description' => __('tools.ask_user.message')],
                'next_step' => ['type' => 'boolean', 'description' => __('tools.ask_user.next_step')],
                'questions' => [
                    'type' => 'array',
                    'description' => __('tools.ask_user.questions'),
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'decision' => ['type' => 'string', 'description' => __('tools.ask_user.decision')],
                            'question' => ['type' => 'string', 'description' => __('tools.ask_user.question')],
                            'answer_type' => ['type' => 'string', 'enum' => array_column(AnswerType::cases(), 'value'), 'description' => __('tools.ask_user.answer_type')],
                            'unit' => ['type' => 'string', 'description' => __('tools.ask_user.unit')],
                            'options' => [
                                'type' => 'array',
                                'description' => __('tools.ask_user.options'),
                                'items' => [
                                    'type' => 'object',
                                    'properties' => [
                                        'label' => ['type' => 'string', 'description' => __('tools.ask_user.label')],
                                        'description' => ['type' => 'string', 'description' => __('tools.ask_user.option_description')],
                                    ],
                                    'required' => ['label'],
                                ],
                            ],
                            'multiple' => ['type' => 'boolean', 'description' => __('tools.ask_user.multiple')],
                        ],
                        'required' => ['decision', 'question', 'answer_type'],
                    ],
                ],
            ],
            'required' => ['message', 'next_step', 'questions'],
        ];
    }

    /**
     * @return array{questions: list<array{question: string, answerType: string, unit: ?string, options: list<array{label: string, description: ?string}>, multiple: bool}>, questionsText: string, isNextStep: bool}
     */
    public function handle(array $arguments): array
    {
        if ($this->closingReply !== null) {
            throw new RuntimeException('You already asked the user this turn; their answer comes in their next message.');
        }

        $isNextStep = ($arguments['next_step'] ?? false) === true && count((array) ($arguments['questions'] ?? [])) === 1;

        $validator = Validator::make($arguments, [
            'message' => ['required', 'string'],
            'next_step' => ['nullable', 'boolean'],
            'questions' => ['required', 'list'],
            'questions.*.decision' => ['required', 'string'],
            'questions.*.question' => ['required', 'string'],
            'questions.*.answer_type' => ['required', Rule::enum(AnswerType::class)],
            'questions.*.unit' => ['nullable', 'string'],
            'questions.*.options' => [Rule::requiredIf($isNextStep), 'nullable', 'list'],
            'questions.*.options.*.label' => ['required', 'string'],
            'questions.*.options.*.description' => ['nullable', 'string'],
            'questions.*.multiple' => ['nullable', 'boolean'],
        ], [
            'questions.*.answer_type.required' => __('tools.ask_user.missing_answer_type', ['types' => __('tools.ask_user.answer_type')]),
        ]);
        if ($validator->fails()) {
            throw new RuntimeException(implode(' ', array_unique($validator->errors()->all())));
        }
        $this->requireDatesInDatedOptions($arguments['questions']);

        $questions = array_map(fn (array $question) => [
            'question' => trim($question['question']),
            'answerType' => $question['answer_type'],
            'unit' => $question['unit'] ?? null,
            'options' => array_map(fn (array $option) => [
                'label' => trim($option['label']),
                'description' => $option['description'] ?? null,
            ], $question['options'] ?? []),
            'multiple' => (bool) ($question['multiple'] ?? false),
        ], $arguments['questions']);
        $questionsText = implode("\n\n", array_column($questions, 'question'));
        $this->closingReply = trim($arguments['message'])."\n\n{$questionsText}";

        return ['questions' => $questions, 'questionsText' => $questionsText, 'isNextStep' => $isNextStep];
    }

    /**
     * @param  list<array<string, mixed>>  $questions
     */
    private function requireDatesInDatedOptions(array $questions): void
    {
        $undated = collect($questions)
            ->filter(fn (array $question) => AnswerType::from($question['answer_type'])->isDated())
            ->flatMap(fn (array $question) => array_column($question['options'] ?? [], 'label'))
            ->reject(fn (string $label) => preg_match('/\d/', $label) === 1);

        if ($undated->isNotEmpty()) {
            throw new RuntimeException(__('tools.ask_user.undated_options', ['options' => $undated->implode(', ')]));
        }
    }

    public function closingReply(): ?string
    {
        return $this->closingReply;
    }

    public function timeoutSeconds(): int
    {
        return config('agent.tool_timeout');
    }

    public function retryAttempts(): int
    {
        return 1;
    }
}

<?php

namespace App\Http\Requests\Assistants;

use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Helpers\SentimentDefinitions;
use App\Rules\ValidTermRuleSection;
use App\Services\AgentLoop\ToolCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

abstract class AssistantRequest extends FormRequest
{
    /**
     * The rules of everything about an assistant that can be set when they
     * are created and changed later.
     *
     * @param  mixed  $prompt  the prompt being saved, which the picked term rule section has to be in
     * @return array<string, array<int, mixed>>
     */
    protected function sharedRules(mixed $prompt): array
    {
        $section = $this->input('agent_config.termRules.section');

        return [
            'description' => ['nullable', 'string'],
            'opening_message' => ['nullable', 'string'],
            'prompt' => ['nullable', 'array'],
            'archive_id' => ['nullable', 'integer', 'exists:archives,id'],
            'mode' => ['sometimes', Rule::enum(AssistantMode::class)],
            'portrait_type' => ['sometimes', Rule::enum(AssistantPortraitType::class)],
            'hovers' => ['sometimes', 'boolean'],
            'shimmers' => ['sometimes', 'boolean'],
            'shows_sources' => ['sometimes', 'boolean'],
            'agent_config' => ['sometimes', 'array'],
            'agent_config.termRules' => ['sometimes', 'array'],
            'agent_config.termRules.section' => ['nullable', 'string', new ValidTermRuleSection(is_array($prompt) ? $prompt : [], is_string($section) ? $section : null)],
            'agent_config.termRules.markTerms' => ['sometimes', 'boolean'],
            'agent_config.termRules.swapInvariant' => ['sometimes', 'boolean'],
            'agent_config.termRules.highlightMissing' => ['sometimes', 'boolean'],
            'tools' => ['sometimes', 'array'],
            'tools.*' => ['string', 'distinct', Rule::in(ToolCatalog::names())],
            ...SentimentDefinitions::rules(),
        ];
    }
}

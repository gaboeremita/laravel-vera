<?php

namespace App\Actions\Assistants;

use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\User;
use App\Services\LlmProviders\LlmManager;

class CheckToolCallingSupport
{
    public function __construct(private readonly LlmManager $llmManager) {}

    /**
     * Whether the model this user chose for the assistant can call tools.
     */
    public function handle(Assistant $assistant, User $user): bool
    {
        $assistantUser = AssistantUser::whereBelongsTo($assistant)->whereBelongsTo($user)->first();

        return $assistantUser !== null && $this->llmManager->selectedModel($assistantUser)?->supports_tools === true;
    }
}

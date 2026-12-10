<?php

namespace App\Services\Chat\Prompt;

use App\Actions\Assistants\AppendExpressionTags;
use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\Enums\Posture;

class ExpressionTagsPrompt implements PromptContributor
{
    public function __construct(private readonly AppendExpressionTags $appendExpressionTags) {}

    public function contribute(ChatTurnContext $turn, PromptDirector $director): void
    {
        if (! $turn->channel()->showsExpressions()) {
            $director->except(['emotion tags', 'pose tags']);

            return;
        }

        $this->appendExpressionTags->handle($director, $turn->assistant, $turn->world()?->residentPosture ?? Posture::Standing);
    }
}

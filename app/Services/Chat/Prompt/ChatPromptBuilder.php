<?php

namespace App\Services\Chat\Prompt;

use App\Contracts\PromptContributor;
use App\Directors\PromptDirector;
use App\DTOs\ChatTurnContext;
use App\DTOs\PromptLayout;
use Illuminate\Contracts\Container\Container;

class ChatPromptBuilder
{
    public function __construct(private readonly Container $container) {}

    /**
     * The assistant's prompt for the turn, with the model's own prompts and what each of the channel's contributors adds.
     */
    public function build(ChatTurnContext $turn): PromptLayout
    {
        $director = (new PromptDirector($turn->assistant->prompt))
            ->except($turn->channel()->excludedSections())
            ->withModelPrompts($turn->aiModel);

        foreach ($turn->channel()->promptContributors() as $contributor) {
            /** @var PromptContributor $contributor */
            $contributor = $this->container->make($contributor);
            $contributor->contribute($turn, $director);
        }

        return $director->build();
    }
}

<?php

namespace App\Services\Chat\Tools;

use App\Contracts\AgentTool;
use App\Contracts\ChoosesReplyAction;
use App\Contracts\ReportsTurnOutcome;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use Illuminate\Contracts\Container\Container;

/**
 * The tools one chat turn has, from the channel's tool providers.
 */
class ChatToolset
{
    /**
     * @param  list<ToolProvider>  $providers
     * @param  list<AgentTool>  $tools
     */
    private function __construct(
        private readonly array $providers,
        public readonly array $tools,
    ) {}

    public static function gather(ChatTurnContext $turn, Container $container): self
    {
        $providers = array_map(fn (string $provider) => $container->make($provider), $turn->channel()->toolProviders());

        return new self($providers, array_merge(...array_map(fn (ToolProvider $provider) => $provider->tools($turn), $providers)));
    }

    /**
     * @return ?array<string, mixed>
     */
    public function chosenAction(): ?array
    {
        foreach ($this->providers as $provider) {
            $action = $provider instanceof ChoosesReplyAction ? $provider->chosenAction() : null;
            if ($action !== null) {
                return $action;
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    public function outcome(ChatTurnContext $turn, string $reply): array
    {
        $outcome = [];
        foreach ($this->providers as $provider) {
            if ($provider instanceof ReportsTurnOutcome) {
                $outcome = [...$outcome, ...$provider->outcome($turn, $reply)];
            }
        }

        return $outcome;
    }
}

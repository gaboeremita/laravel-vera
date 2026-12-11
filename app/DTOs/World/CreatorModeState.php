<?php

namespace App\DTOs\World;

class CreatorModeState
{
    /**
     * @param  string  $content  the message without its activation tags
     * @param  ?string  $notice  what the player is told about an activation they tried
     * @param  bool  $creatorTurn  whether the message gives creator commands while creator mode is on
     * @param  bool  $onlyActivation  whether the message was only a failed activation, with nothing left to answer
     */
    public function __construct(
        public readonly string $content,
        public readonly bool $active,
        public readonly ?string $notice,
        public readonly bool $creatorTurn,
        public readonly bool $onlyActivation,
    ) {}

    /**
     * @return array{active: bool, notice: ?string}
     */
    public function toPayload(): array
    {
        return ['active' => $this->active, 'notice' => $this->notice];
    }
}

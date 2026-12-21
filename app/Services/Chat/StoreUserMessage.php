<?php

namespace App\Services\Chat;

use App\DTOs\IncomingChatMessage;
use App\Enums\MessageSource;
use App\Models\Conversations\Message;
use App\Models\Media\Image;

class StoreUserMessage
{
    /**
     * Stores the message and the first image sent with it, loaded as the message's image.
     */
    public function handle(IncomingChatMessage $incoming): Message
    {
        $conversation = $incoming->conversation;

        $message = $conversation->messages()->create([
            'role' => 'user',
            'discord_message_id' => $incoming->discordMessageId,
            'content' => $incoming->attributedContent(),
            'source' => $incoming->continuation === null ? null : MessageSource::Subagents,
        ]);

        $image = $incoming->images !== []
            ? Image::storeFromBase64($incoming->images[0], $message, $incoming->mediaPath())
            : null;

        return $message->setRelation('image', $image);
    }
}

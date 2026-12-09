<?php

namespace App\Http\Resources\Chat;

use App\DTOs\ChatTurnReply;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property ChatTurnReply $resource
 */
class ChatReplyResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Fields the reply doesn't have are left out: the client reads the expression
     * from the content's tags unless emotion, intimate and pose are sent.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $reply = $this->resource;

        return [
            'conversation_id' => $reply->conversation->id,
            'content' => $reply->content,
            'userContent' => $reply->userContent,
            'thinking' => $reply->thinking,
            'tts_instructions' => $reply->ttsInstructions,
            'tool_calls' => $reply->toolCalls,
            $this->mergeWhen($reply->expression !== null, fn () => $reply->expression),
            'image_url' => $this->whenNotNull($reply->imageUrl),
            'video' => $this->whenNotNull($reply->video),
            'system_prompt' => $this->whenNotNull($reply->systemPrompt),
            'usage' => $this->whenNotNull($reply->usage),
            'action' => $this->whenNotNull($reply->action),
            'audioBase64' => $this->when($reply->speech !== null, fn () => base64_encode($reply->speech->audio)),
            'audioContentType' => $this->when($reply->speech !== null, fn () => $reply->speech->contentType),
            'audioError' => $this->whenNotNull($reply->speechError),
            ...$reply->details,
        ];
    }
}

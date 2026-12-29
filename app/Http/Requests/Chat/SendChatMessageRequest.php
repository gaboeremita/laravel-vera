<?php

namespace App\Http\Requests\Chat;

use App\Enums\ReplyDelivery;
use Illuminate\Foundation\Http\FormRequest;

class SendChatMessageRequest extends FormRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'message' => ['required', 'array'],
            'message.content' => ['nullable', 'string'],
            'message.images' => ['sometimes', 'array'],
            'voice_mode' => ['sometimes', 'boolean'],
            'requestId' => ['sometimes', 'uuid'],
        ];
    }

    public function messageContent(): string
    {
        return $this->validated('message.content') ?? '';
    }

    /**
     * @return list<string> base64 images
     */
    public function images(): array
    {
        return $this->validated('message.images') ?? [];
    }

    /**
     * The same for every attempt to send one message.
     */
    public function requestId(): ?string
    {
        return $this->validated('requestId');
    }

    public function delivery(): ReplyDelivery
    {
        return $this->boolean('voice_mode') ? ReplyDelivery::LiveVoice : ReplyDelivery::Text;
    }
}

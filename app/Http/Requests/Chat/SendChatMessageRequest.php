<?php

namespace App\Http\Requests\Chat;

use App\Enums\ReplyDelivery;
use Illuminate\Foundation\Http\FormRequest;

class SendChatMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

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

    public function delivery(): ReplyDelivery
    {
        return $this->boolean('voice_mode') ? ReplyDelivery::LiveVoice : ReplyDelivery::Text;
    }
}

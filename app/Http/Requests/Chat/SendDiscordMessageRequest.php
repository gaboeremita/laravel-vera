<?php

namespace App\Http\Requests\Chat;

use Illuminate\Foundation\Http\FormRequest;

class SendDiscordMessageRequest extends FormRequest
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
            'channel_id' => ['required', 'string'],
            'message_id' => ['nullable', 'string'],
            'content' => ['nullable', 'string'],
            'images' => ['sometimes', 'array'],
            'audio' => ['nullable', 'string', 'max:2000000'],
            'audioContentType' => ['required_with:audio', 'nullable', 'string'],
            'dm_username' => ['nullable', 'string'],
            'author_username' => ['nullable', 'string'],
        ];
    }
}

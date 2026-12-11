<?php

namespace App\Http\Requests\World\Residents;

use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Http\Requests\Assistants\StoreAssistantRequest;
use Illuminate\Support\Str;

class StoreNpcRequest extends StoreAssistantRequest
{
    /**
     * An NPC always acts on their own and has a 3D body.
     */
    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        $this->merge([
            'slug' => Str::slug($this->string('name')->toString()).'-'.Str::lower(Str::random(6)),
            'mode' => AssistantMode::Agent->value,
            'portrait_type' => AssistantPortraitType::Avatar3D->value,
        ]);
    }

    protected function modelPresence(): string
    {
        return 'required';
    }
}

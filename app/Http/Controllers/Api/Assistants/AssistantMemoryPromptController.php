<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Rules\ValidPromptStructure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantMemoryPromptController extends Controller
{
    public function show(AssistantUser $assistantUser): JsonResponse
    {
        return response()->json($assistantUser->memory_prompt ?? (object) []);
    }

    public function update(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $validated = $request->validate([
            'memory_prompt' => [
                'present',
                'nullable',
                'array',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value === null || $value === []) {
                        return;
                    }

                    (new ValidPromptStructure)->validate($attribute, $value, $fail);
                },
            ],
        ]);

        $assistantUser->update([
            'memory_prompt' => ($validated['memory_prompt'] ?? null) ?: null,
        ]);

        return response()->json($assistantUser->memory_prompt ?? (object) []);
    }
}

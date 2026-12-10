<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Rules\ValidPromptStructure;
use App\Rules\ValidTermRuleSection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantPromptController extends Controller
{
    public function show(AssistantUser $assistantUser): JsonResponse
    {
        return response()->json($assistantUser->assistant->prompt);
    }

    public function store(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $model = $assistantUser->assistant;

        if (! empty($model->prompt)) {
            return response()->json(['message' => 'Prompt already exists.'], 409);
        }

        $prompt = $request->input('prompt');

        $validated = $request->validate([
            'prompt' => [
                'required',
                'array',
                new ValidPromptStructure,
                new ValidTermRuleSection(is_array($prompt) ? $prompt : [], $model->termRuleSettings()['section'], sectionMustExist: false),
            ],
        ]);

        $model->update(['prompt' => $validated['prompt']]);

        return response()->json($model->prompt, 201);
    }

    public function update(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $prompt = $request->input('prompt');

        $validated = $request->validate([
            'prompt' => [
                'required',
                'array',
                new ValidPromptStructure,
                new ValidTermRuleSection(is_array($prompt) ? $prompt : [], $assistantUser->assistant->termRuleSettings()['section'], sectionMustExist: false),
            ],
        ]);

        $assistantUser->assistant->update(['prompt' => $validated['prompt']]);

        return response()->json($assistantUser->assistant->prompt);
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        $assistantUser->assistant->update(['prompt' => []]);

        return response()->json(['message' => 'Prompt deleted.']);
    }
}

<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Http\Controllers\Controller;
use App\Models\Assistants\Assistant;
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

        abort_unless(empty($model->prompt), 409, 'Prompt already exists.');

        $model->update(['prompt' => $this->validatedPrompt($request, $model)]);

        return response()->json($model->prompt, 201);
    }

    public function update(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $assistantUser->assistant->update(['prompt' => $this->validatedPrompt($request, $assistantUser->assistant)]);

        return response()->json($assistantUser->assistant->prompt);
    }

    public function destroy(AssistantUser $assistantUser): JsonResponse
    {
        $assistantUser->assistant->update(['prompt' => []]);

        return response()->json(['message' => 'Prompt deleted.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedPrompt(Request $request, Assistant $assistant): array
    {
        $prompt = $request->input('prompt');

        return $request->validate([
            'prompt' => [
                'required',
                'array',
                new ValidPromptStructure,
                new ValidTermRuleSection(is_array($prompt) ? $prompt : [], $assistant->termRuleSettings()['section'], sectionMustExist: false),
            ],
        ])['prompt'];
    }
}

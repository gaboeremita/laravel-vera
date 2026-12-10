<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\StoreUploadedFile;
use App\Enums\AssistantPortraitType;
use App\Http\Controllers\Controller;
use App\Http\Resources\Assistants\EmotionResource;
use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Emotion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

class AssistantEmotionController extends Controller
{
    public function __construct(private readonly StoreUploadedFile $storeUploadedFile) {}

    public function store(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        if ($assistantUser->assistant->portrait_type === AssistantPortraitType::Avatar3D) {
            return response()->json(['message' => '3D avatar assistants use poses, not emotions.'], 422);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('emotions', 'name')->where('assistant_id', $assistantUser->assistant_id)],
            'restricted' => ['sometimes', 'boolean'],
            ...$this->changeableRules(),
        ], $this->messages());

        return $this->save($assistantUser->assistant->emotions()->make(['restricted' => $validated['restricted'] ?? false]), $validated, 201);
    }

    public function update(Request $request, AssistantUser $assistantUser, Emotion $emotion): JsonResponse
    {
        return $this->save($emotion, $request->validate([
            'name' => ['sometimes', 'string', 'max:255', Rule::unique('emotions', 'name')->where('assistant_id', $assistantUser->assistant_id)->ignore($emotion)],
            ...$this->changeableRules(),
        ], $this->messages()));
    }

    public function destroy(AssistantUser $assistantUser, Emotion $emotion): JsonResponse
    {
        if ($emotion->name === 'default') {
            return response()->json(['message' => 'The default emotion cannot be deleted.'], 422);
        }

        if ($emotion->image !== null) {
            $this->storeUploadedFile->delete($emotion->image);
        }
        $emotion->delete();

        return response()->json(['message' => 'Emotion deleted']);
    }

    /**
     * @return array<string, array<int, string>>
     */
    private function changeableRules(): array
    {
        return [
            'image' => ['sometimes', 'file', 'image', 'max:10480'],
            ...Emotion::blendshapeRules(),
        ];
    }

    /**
     * @return array<string, string>
     */
    private function messages(): array
    {
        return ['name.unique' => 'This emotion name already exists.'];
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function save(Emotion $emotion, array $validated, int $status = 200): JsonResponse
    {
        if (isset($validated['vrm_blendshapes'])) {
            $validated['vrm_blendshapes'] = Emotion::normalizeBlendshapes($validated['vrm_blendshapes']);
        }
        $emotion->fill(Arr::only($validated, ['name', 'vrm_blendshapes']))->save();

        if (isset($validated['image'])) {
            $this->storeUploadedFile->handle($emotion->image(), $validated['image'], "emotions/{$emotion->assistant_id}");
        }

        return response()->json((new EmotionResource($emotion))->resolve(), $status);
    }
}

<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Enums\AssistantPortraitType;
use App\Http\Controllers\Controller;
use App\Models\Assistants\Emotion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class AssistantEmotionController extends Controller
{
    public function store(Request $request, int $assistantId): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->findOrFail($assistantId);

        if ($assistant->portrait_type === AssistantPortraitType::Avatar3D) {
            return response()->json([
                'message' => '3D avatar assistants use poses, not emotions.',
            ], 422);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'image' => ['sometimes', 'file', 'image', 'max:10480'],
            'restricted' => ['sometimes', 'boolean'],
            'vrm_blendshapes' => ['sometimes', 'array'],
            'vrm_blendshapes.*.expression' => ['required', 'string', 'max:100'],
            'vrm_blendshapes.*.weight' => ['required', 'numeric', 'min:0', 'max:100'],
        ]);

        if ($assistant->emotions()->where('name', $validated['name'])->exists()) {
            return response()->json([
                'message' => 'This emotion name already exists.',
                'errors' => ['name' => ['This emotion name already exists.']],
            ], 422);
        }

        $emotion = $assistant->emotions()->create([
            'name' => $validated['name'],
            'restricted' => $validated['restricted'] ?? false,
            'vrm_blendshapes' => Emotion::normalizeBlendshapes($validated['vrm_blendshapes'] ?? null),
        ]);

        if (isset($validated['image'])) {
            $this->storeImageForEmotion($emotion, $validated['image'], $assistant->id);
        }

        return response()->json([
            'id' => $emotion->id,
            'name' => $emotion->name,
            'image_url' => $emotion->image?->url,
            'vrm_blendshapes' => $emotion->vrm_blendshapes,
        ], 201);
    }

    public function update(Request $request, int $assistantId, int $emotionId): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->findOrFail($assistantId);

        $emotion = $assistant->emotions()->findOrFail($emotionId);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'image' => ['sometimes', 'file', 'image', 'max:10480'],
            'vrm_blendshapes' => ['sometimes', 'array'],
            'vrm_blendshapes.*.expression' => ['required', 'string', 'max:100'],
            'vrm_blendshapes.*.weight' => ['required', 'numeric', 'min:0', 'max:100'],
        ]);

        if (isset($validated['name']) && $validated['name'] !== $emotion->name) {
            if ($assistant->emotions()->where('name', $validated['name'])->exists()) {
                return response()->json([
                    'message' => 'This emotion name already exists.',
                    'errors' => ['name' => ['This emotion name already exists.']],
                ], 422);
            }

            $emotion->update(['name' => $validated['name']]);
        }

        if (isset($validated['image'])) {
            if ($emotion->image) {
                Storage::disk($emotion->image->disk)->delete($emotion->image->path);
                $emotion->image->delete();
            }

            $this->storeImageForEmotion($emotion, $validated['image'], $assistant->id);
        }

        if (array_key_exists('vrm_blendshapes', $validated)) {
            $emotion->update(['vrm_blendshapes' => Emotion::normalizeBlendshapes($validated['vrm_blendshapes'])]);
        }

        $emotion->load('image');

        return response()->json([
            'id' => $emotion->id,
            'name' => $emotion->name,
            'image_url' => $emotion->image?->url,
            'vrm_blendshapes' => $emotion->vrm_blendshapes,
        ]);
    }

    public function destroy(Request $request, int $assistantId, int $emotionId): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->findOrFail($assistantId);

        $emotion = $assistant->emotions()->findOrFail($emotionId);

        if ($emotion->name === 'default') {
            return response()->json([
                'message' => 'The default emotion cannot be deleted.',
            ], 422);
        }

        if ($emotion->image) {
            Storage::disk($emotion->image->disk)->delete($emotion->image->path);
        }

        $emotion->delete();

        return response()->json(['message' => 'Emotion deleted']);
    }

    private function storeImageForEmotion(Emotion $emotion, UploadedFile $file, int $assistantId): void
    {
        $path = $file->store("emotions/{$assistantId}", 'public');

        $emotion->image()->create([
            'path' => $path,
            'disk' => 'public',
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
        ]);
    }
}

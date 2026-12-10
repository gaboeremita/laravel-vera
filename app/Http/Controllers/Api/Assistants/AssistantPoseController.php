<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Enums\Posture;
use App\Exceptions\PoseChangeRejected;
use App\Http\Controllers\Controller;
use App\Http\Resources\Assistants\PoseResource;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\AssistantUser;
use App\Models\Assistants\Pose;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AssistantPoseController extends Controller
{
    public function store(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $assistant = $assistantUser->assistant;
        $assistant->ensureTakesPoses();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'posture' => ['sometimes', Rule::enum(Posture::class)],
            'restricted' => ['sometimes', 'boolean'],
            'hold' => ['sometimes', 'boolean'],
            ...Pose::blendshapeRules(),
        ]);
        $this->ensureNameIsFree($assistant, $validated['name'], $validated['posture'] ?? Posture::Standing->value);

        $pose = $assistant->poses()->create([
            ...$validated,
            'vrm_blendshapes' => Pose::normalizeBlendshapes($validated['vrm_blendshapes'] ?? null),
        ]);

        return response()->json((new PoseResource($pose))->resolve(), 201);
    }

    public function update(Request $request, AssistantUser $assistantUser, Pose $pose): JsonResponse
    {
        $assistant = $assistantUser->assistant;

        if ($request->input('name', $pose->name) !== $pose->name) {
            $assistant->ensurePosesAreEditable();
        }
        if ($pose->name === 'default') {
            throw new PoseChangeRejected('The default pose is managed separately.');
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'posture' => ['sometimes', Rule::enum(Posture::class)],
            'hold' => ['sometimes', 'boolean'],
            ...Pose::blendshapeRules(),
        ]);

        $name = $validated['name'] ?? $pose->name;
        $posture = $validated['posture'] ?? $pose->posture->value;
        if ($name !== $pose->name || $posture !== $pose->posture->value) {
            $this->ensureNameIsFree($assistant, $name, $posture);
        }

        if (isset($validated['vrm_blendshapes'])) {
            $validated['vrm_blendshapes'] = Pose::normalizeBlendshapes($validated['vrm_blendshapes']);
        }
        $pose->update($validated);

        return response()->json((new PoseResource($pose))->resolve());
    }

    public function destroy(AssistantUser $assistantUser, Pose $pose): JsonResponse
    {
        $assistantUser->assistant->ensurePosesAreEditable();

        if ($pose->name === 'default') {
            throw new PoseChangeRejected('The default pose cannot be deleted.');
        }

        $pose->deleteWithAnimation();

        return response()->json(['message' => 'Pose deleted']);
    }

    /**
     * Updates (creating first if it doesn't exist yet) the assistant's
     * default pose for a posture — a name-locked, undeletable pose always
     * named "default", mirroring how the image-mode "default" emotion works.
     * Left unconfigured (no blendshapes, no animation), the avatar simply
     * falls back to its existing hardcoded idle/neutral state.
     */
    public function updateDefault(Request $request, AssistantUser $assistantUser): JsonResponse
    {
        $assistantUser->assistant->ensureTakesPoses();

        $validated = $request->validate([
            'posture' => ['sometimes', Rule::enum(Posture::class)],
            ...Pose::blendshapeRules(),
        ]);

        $pose = $assistantUser->assistant->poses()->updateOrCreate(
            ['name' => 'default', 'posture' => $validated['posture'] ?? Posture::Standing->value],
            ['vrm_blendshapes' => Pose::normalizeBlendshapes($validated['vrm_blendshapes'] ?? null)]
        );

        return response()->json((new PoseResource($pose))->resolve());
    }

    /**
     * @throws ValidationException
     */
    private function ensureNameIsFree(Assistant $assistant, string $name, string $posture): void
    {
        if (strtolower($name) === 'default') {
            throw ValidationException::withMessages(['name' => 'This name is reserved for the default pose, which is managed separately.']);
        }

        if ($assistant->poses()->where('name', $name)->where('posture', $posture)->exists()) {
            throw ValidationException::withMessages(['name' => "A {$posture} pose with this name already exists."]);
        }
    }
}

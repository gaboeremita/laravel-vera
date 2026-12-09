<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\DeleteAssistantAssets;
use App\Actions\RenameSentiment;
use App\Actions\StorePoseAnimation;
use App\Actions\SyncBodyClipPoses;
use App\Enums\AssistantBody;
use App\Enums\AssistantKind;
use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Enums\Posture;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\UpdateWorldRequest;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Emotion;
use App\Models\Assistants\Pose;
use App\Models\Media\Image;
use App\Models\User;
use App\Rules\ValidTermRuleSection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Enum;

class AssistantController extends Controller
{
    private const array TERM_RULE_KEYS = ['section', 'markTerms', 'swapInvariant', 'highlightMissing'];

    public function index(Request $request): JsonResponse
    {
        $assistants = $request->user()
            ->assistants()
            ->where('kind', AssistantKind::Assistant)
            ->withCount(['emotions'])
            ->with(['cardImage', 'vrm'])
            ->get()
            ->map(function (Assistant $assistant) use ($request) {
                // Card image takes priority; the 'default' emotion image is
                // the fallback for image-mode assistants without one set.
                $cardImageUrl = $assistant->cardImage?->url;

                if (! $cardImageUrl) {
                    $defaultEmotion = $assistant->emotions()
                        ->where('name', 'default')
                        ->with('image')
                        ->first();

                    $cardImageUrl = $defaultEmotion?->image?->url;
                }

                // Conversation stats for the user's chats with this assistant
                $stats = DB::table('conversations')
                    ->where('owner_type', (new User)->getMorphClass())
                    ->where('owner_id', $request->user()->id)
                    ->where('counterpart_type', (new Assistant)->getMorphClass())
                    ->where('counterpart_id', $assistant->id)
                    ->selectRaw('count(*) as conversations_count, max(updated_at) as last_activity')
                    ->first();

                return [
                    'id' => $assistant->id,
                    'name' => $assistant->name,
                    'slug' => $assistant->slug,
                    'description' => $assistant->description,
                    'kind' => $assistant->kind->value,
                    'portrait_type' => $assistant->portrait_type->value,
                    'vrm_url' => $assistant->vrm?->url,
                    'image_url' => $cardImageUrl,
                    'conversations_count' => (int) ($stats->conversations_count ?? 0),
                    'last_activity' => $stats->last_activity,
                ];
            });

        return response()->json($assistants);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->with(['vrm', 'cardImage'])
            ->findOrFail($id);

        $mapEmotion = fn ($emotion) => [
            'id' => $emotion->id,
            'name' => $emotion->name,
            'image_url' => $emotion->image?->url,
            'vrm_blendshapes' => $emotion->vrm_blendshapes,
        ];

        $emotions = $assistant->emotions()
            ->where('restricted', false)
            ->with('image')
            ->get()
            ->map($mapEmotion);

        $restrictedEmotions = $assistant->emotions()
            ->where('restricted', true)
            ->with('image')
            ->get()
            ->map($mapEmotion);

        $poses = $assistant->poses()
            ->with('animationFile')
            ->get()
            ->map(fn (Pose $pose) => [
                'id' => $pose->id,
                'name' => $pose->name,
                'posture' => $pose->posture->value,
                'restricted' => $pose->restricted,
                'hold' => $pose->hold,
                'vrm_blendshapes' => $pose->vrm_blendshapes,
                'animation_url' => $pose->animationFile?->url,
                'animation_original_name' => $pose->animationFile?->original_name,
            ]);

        return response()->json([
            'id' => $assistant->id,
            'name' => $assistant->name,
            'slug' => $assistant->slug,
            'description' => $assistant->description,
            'opening_message' => $assistant->opening_message,
            'prompt' => $assistant->prompt,
            'agent_config' => [...($assistant->agent_config ?? []), 'termRules' => $assistant->termRuleSettings()],
            'archive_id' => $assistant->archive_id,
            'mode' => $assistant->mode,
            'portrait_type' => $assistant->portrait_type->value,
            'hovers' => $assistant->hovers,
            'shimmers' => $assistant->shimmers,
            'body' => $assistant->body->value,
            'vrm_url' => $assistant->vrm?->url,
            'vrm_original_name' => $assistant->vrm?->original_name,
            'vrm_lod_url' => $assistant->vrm?->lod_url,
            'image_url' => $assistant->cardImage?->url,
            'emotions' => $emotions,
            'restricted_emotions' => $restrictedEmotions,
            'poses' => $poses,
            'sentimentDefinitions' => $assistant->sentiment_definitions ?? [],
        ]);
    }

    public function store(Request $request, AssistantKind $kind = AssistantKind::Assistant): JsonResponse
    {
        if (is_string($request->input('prompt'))) {
            $request->merge(['prompt' => json_decode($request->input('prompt'), true)]);
        }
        if (is_string($request->input('agent_config'))) {
            $request->merge(['agent_config' => json_decode($request->input('agent_config'), true)]);
        }
        if (is_string($request->input('sentimentDefinitions'))) {
            $request->merge(['sentimentDefinitions' => json_decode($request->input('sentimentDefinitions'), true)]);
        }

        $isAvatarMode = $request->input('portrait_type') === AssistantPortraitType::Avatar3D->value;
        $body = AssistantBody::tryFrom((string) $request->input('body')) ?? AssistantBody::Humanoid;

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'unique:assistants,slug'],
            'description' => ['nullable', 'string'],
            'opening_message' => ['nullable', 'string'],
            'prompt' => ['nullable', 'array'],
            'archive_id' => ['nullable', 'integer', 'exists:archives,id'],
            'mode' => ['sometimes', new Enum(AssistantMode::class)],
            'portrait_type' => ['sometimes', new Enum(AssistantPortraitType::class)],
            'hovers' => ['sometimes', 'boolean'],
            'shimmers' => ['sometimes', 'boolean'],
            'body' => ['sometimes', new Enum(AssistantBody::class)],
            'vrm' => $kind === AssistantKind::WorldNpc
                ? ['required', 'file', 'extensions:'.$body->modelExtension(), 'max:51200']
                : ['sometimes', 'file', 'extensions:'.$body->modelExtension(), 'max:51200'],
            'emotions' => $isAvatarMode ? ['prohibited'] : ['required', 'array', 'min:1'],
            'emotions.*.name' => ['required', 'string', 'max:255', 'distinct'],
            'emotions.*.image' => ['required', 'file', 'image', 'max:10480'],
            'restricted_emotions' => $isAvatarMode ? ['prohibited'] : ['sometimes', 'array'],
            'restricted_emotions.*.name' => ['required', 'string', 'max:255', 'distinct'],
            'restricted_emotions.*.image' => ['required', 'file', 'image', 'max:10480'],
            'poses' => $isAvatarMode && ! $body->carriesClips() ? ['sometimes', 'array'] : ['prohibited'],
            'poses.*.name' => ['required', 'string', 'max:255'],
            'poses.*.posture' => ['sometimes', new Enum(Posture::class)],
            'poses.*.restricted' => ['sometimes', 'boolean'],
            'poses.*.hold' => ['sometimes', 'boolean'],
            'poses.*.vrm_blendshapes' => ['sometimes', 'array'],
            'poses.*.vrm_blendshapes.*.expression' => ['required', 'string', 'max:100'],
            'poses.*.vrm_blendshapes.*.weight' => ['required', 'numeric', 'min:0', 'max:100'],
            'poses.*.animation' => ['sometimes', 'file', 'extensions:vrma,fbx', 'max:10240'],
            ...$this->termRuleValidation($request, $request->input('prompt') ?? []),
            ...UpdateWorldRequest::sentimentDefinitionRules(),
        ]);

        $duplicatePose = collect($validated['poses'] ?? [])
            ->map(fn (array $pose) => ($pose['posture'] ?? Posture::Standing->value).'|'.$pose['name'])
            ->duplicates()
            ->isNotEmpty();

        if ($duplicatePose) {
            return response()->json([
                'message' => 'Pose names must be unique within each posture.',
                'errors' => ['poses' => ['Pose names must be unique within each posture.']],
            ], 422);
        }

        $duplicateAcrossArrays = collect($validated['emotions'] ?? [])
            ->pluck('name')
            ->intersect(collect($validated['restricted_emotions'] ?? [])->pluck('name'))
            ->isNotEmpty();

        if ($duplicateAcrossArrays) {
            return response()->json([
                'message' => 'Emotion names must be unique across emotions and restricted_emotions.',
                'errors' => ['emotions' => ['Emotion names must be unique across emotions and restricted_emotions.']],
            ], 422);
        }

        if (! $isAvatarMode) {
            $hasDefault = collect($validated['emotions'] ?? [])
                ->contains(fn ($e) => $e['name'] === 'default');

            if (! $hasDefault) {
                return response()->json([
                    'message' => 'A "default" emotion is required.',
                    'errors' => ['emotions' => ['A "default" emotion is required.']],
                ], 422);
            }
        }

        $clipNames = $body->carriesClips() && isset($validated['vrm']) ? SyncBodyClipPoses::uploadedClipNames($validated['vrm']) : [];

        $assistant = DB::transaction(function () use ($request, $validated, $kind, $body, $clipNames) {
            $assistant = Assistant::create([
                'name' => $validated['name'],
                'slug' => $validated['slug'],
                'description' => $validated['description'] ?? null,
                'opening_message' => $validated['opening_message'] ?? null,
                'prompt' => $validated['prompt'] ?? [],
                'agent_config' => isset($validated['agent_config']['termRules']) ? ['termRules' => Arr::only($validated['agent_config']['termRules'], self::TERM_RULE_KEYS)] : null,
                'archive_id' => $validated['archive_id'] ?? null,
                'mode' => $validated['mode'] ?? AssistantMode::Assistant->value,
                'portrait_type' => $validated['portrait_type'] ?? AssistantPortraitType::Image->value,
                'hovers' => $validated['hovers'] ?? false,
                'shimmers' => $validated['shimmers'] ?? false,
                'body' => $body,
                'kind' => $kind,
                'sentiment_definitions' => $this->sentimentDefinitions($validated['sentimentDefinitions'] ?? []),
            ]);

            $request->user()->assistants()->attach($assistant->id);

            if (isset($validated['vrm'])) {
                $vrm = $validated['vrm'];
                $path = $vrm->store("vrm/{$assistant->id}", 'public');

                $assistant->vrm()->create([
                    'path' => $path,
                    'disk' => 'public',
                    'mime_type' => 'application/octet-stream',
                    'size' => $vrm->getSize(),
                    'original_name' => $vrm->getClientOriginalName(),
                ]);
            }

            if ($body->carriesClips()) {
                app(SyncBodyClipPoses::class)->handle($assistant, $clipNames);
            }

            $storeEmotion = function (array $emotionData, bool $restricted) use ($assistant): void {
                $emotion = $assistant->emotions()->create([
                    'name' => $emotionData['name'],
                    'restricted' => $restricted,
                    'vrm_blendshapes' => Emotion::normalizeBlendshapes($emotionData['vrm_blendshapes'] ?? null),
                ]);

                if (isset($emotionData['image'])) {
                    $path = $emotionData['image']->store("emotions/{$assistant->id}", 'public');

                    $emotion->image()->create([
                        'path' => $path,
                        'disk' => 'public',
                        'mime_type' => $emotionData['image']->getMimeType(),
                        'size' => $emotionData['image']->getSize(),
                    ]);
                }
            };

            foreach ($validated['emotions'] ?? [] as $emotionData) {
                $storeEmotion($emotionData, false);
            }

            foreach ($validated['restricted_emotions'] ?? [] as $emotionData) {
                $storeEmotion($emotionData, true);
            }

            foreach ($validated['poses'] ?? [] as $poseData) {
                $pose = $assistant->poses()->create([
                    'name' => $poseData['name'],
                    'posture' => $poseData['posture'] ?? Posture::Standing->value,
                    'restricted' => $poseData['restricted'] ?? false,
                    'hold' => $poseData['hold'] ?? false,
                    'vrm_blendshapes' => Pose::normalizeBlendshapes($poseData['vrm_blendshapes'] ?? null),
                ]);

                if (isset($poseData['animation'])) {
                    app(StorePoseAnimation::class)->handle($pose, $poseData['animation']);
                }
            }

            return $assistant;
        });

        return response()->json($assistant, 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', "unique:assistants,slug,{$assistant->id}"],
            'description' => ['nullable', 'string'],
            'opening_message' => ['nullable', 'string'],
            'prompt' => ['nullable', 'array'],
            'archive_id' => ['nullable', 'integer', 'exists:archives,id'],
            'mode' => ['sometimes', new Enum(AssistantMode::class)],
            'portrait_type' => ['sometimes', new Enum(AssistantPortraitType::class)],
            'hovers' => ['sometimes', 'boolean'],
            'shimmers' => ['sometimes', 'boolean'],
            ...$this->termRuleValidation($request, $request->input('prompt') ?? $assistant->prompt ?? []),
            ...UpdateWorldRequest::sentimentDefinitionRules(),
        ]);

        $sentimentDefinitions = $validated['sentimentDefinitions'] ?? null;
        unset($validated['sentimentDefinitions']);
        if ($sentimentDefinitions !== null) {
            $validated['sentiment_definitions'] = $this->sentimentDefinitions($sentimentDefinitions);
        }

        $termRules = $validated['agent_config']['termRules'] ?? null;
        unset($validated['agent_config']);
        if ($termRules !== null) {
            $validated['agent_config'] = [
                ...($assistant->agent_config ?? []),
                'termRules' => [...($assistant->agent_config['termRules'] ?? []), ...Arr::only($termRules, self::TERM_RULE_KEYS)],
            ];
        }

        DB::transaction(function () use ($assistant, $validated, $sentimentDefinitions) {
            if ($sentimentDefinitions !== null) {
                app(RenameSentiment::class)->handle($assistant, $sentimentDefinitions);
            }
            $assistant->update($validated);
        });

        return response()->json($assistant);
    }

    /**
     * @param  array<int, array{name: string, description: string}>  $definitions
     * @return array<int, array{name: string, description: string}>
     */
    private function sentimentDefinitions(array $definitions): array
    {
        return collect($definitions)->map(fn (array $definition) => ['name' => trim($definition['name']), 'description' => trim($definition['description'])])->values()->all();
    }

    /**
     * Rules for the term rule settings, checking the picked section against the prompt being saved.
     *
     * @return array<string, array<int, mixed>>
     */
    private function termRuleValidation(Request $request, mixed $prompt): array
    {
        $section = $request->input('agent_config.termRules.section');

        return [
            'agent_config' => ['sometimes', 'array'],
            'agent_config.termRules' => ['sometimes', 'array'],
            'agent_config.termRules.section' => [
                'nullable',
                'string',
                new ValidTermRuleSection(is_array($prompt) ? $prompt : [], is_string($section) ? $section : null),
            ],
            'agent_config.termRules.markTerms' => ['sometimes', 'boolean'],
            'agent_config.termRules.swapInvariant' => ['sometimes', 'boolean'],
            'agent_config.termRules.highlightMissing' => ['sometimes', 'boolean'],
        ];
    }

    public function destroy(Request $request, int $id, DeleteAssistantAssets $deleteAssistantAssets): JsonResponse
    {
        $assistant = $request->user()
            ->assistants()
            ->findOrFail($id);
        $deleteAssistantAssets->handle($assistant);

        return response()->json(['message' => 'Assistant deleted']);
    }
}

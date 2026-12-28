<?php

namespace App\Actions\Assistants;

use App\Actions\StoreUploadedFile;
use App\Enums\AssistantBody;
use App\Enums\AssistantKind;
use App\Enums\AssistantMode;
use App\Enums\AssistantPortraitType;
use App\Helpers\SentimentDefinitions;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use App\Models\User;
use App\Services\AgentLoop\ToolCatalog;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class CreateAssistant
{
    public function __construct(
        private readonly StoreUploadedFile $storeUploadedFile,
        private readonly StorePoseAnimation $storePoseAnimation,
        private readonly SyncBodyClipPoses $syncBodyClipPoses,
        private readonly SavePickedNames $savePickedNames,
    ) {}

    /**
     * Creates an assistant or an NPC of the user with their 3D model,
     * emotions and poses. Without picked tools, they get the ones their kind starts with.
     *
     * @param  array<string, mixed>  $validated  from StoreAssistantRequest
     */
    public function handle(User $user, AssistantKind $kind, array $validated): Assistant
    {
        $body = AssistantBody::from($validated['body'] ?? AssistantBody::Humanoid->value);
        $clipNames = $body->carriesClips() && isset($validated['vrm']) ? SyncBodyClipPoses::uploadedClipNames($validated['vrm']) : [];

        return DB::transaction(function () use ($user, $kind, $validated, $body, $clipNames): Assistant {
            $assistant = Assistant::create([
                'mode' => AssistantMode::Assistant,
                'portrait_type' => AssistantPortraitType::Image,
                'hovers' => false,
                'shimmers' => false,
                'shows_sources' => false,
                ...Arr::only($validated, ['name', 'slug', 'description', 'opening_message', 'archive_id', 'mode', 'portrait_type', 'hovers', 'shimmers', 'shows_sources', 'agent_config']),
                'prompt' => $validated['prompt'] ?? [],
                'body' => $body,
                'kind' => $kind,
                'sentiment_definitions' => SentimentDefinitions::toStore($validated['sentimentDefinitions'] ?? []),
            ]);
            $user->assistants()->attach($assistant->id);
            $this->savePickedNames->handle($assistant->tools(), $validated['tools'] ?? ToolCatalog::startingNames($kind));

            if (isset($validated['vrm'])) {
                $this->storeUploadedFile->handle($assistant->vrm(), $validated['vrm'], "vrm/{$assistant->id}", ['mime_type' => 'application/octet-stream']);
            }
            if ($body->carriesClips()) {
                $this->syncBodyClipPoses->handle($assistant, $clipNames);
            }

            $this->createEmotions($assistant, $validated['emotions'] ?? [], restricted: false);
            $this->createEmotions($assistant, $validated['restricted_emotions'] ?? [], restricted: true);
            $this->createPoses($assistant, $validated['poses'] ?? []);

            return $assistant;
        });
    }

    /**
     * @param  array<int, array<string, mixed>>  $emotions
     */
    private function createEmotions(Assistant $assistant, array $emotions, bool $restricted): void
    {
        foreach ($emotions as $emotionData) {
            $emotion = $assistant->emotions()->create(['name' => $emotionData['name'], 'restricted' => $restricted]);
            $this->storeUploadedFile->handle($emotion->image(), $emotionData['image'], "emotions/{$assistant->id}");
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $poses
     */
    private function createPoses(Assistant $assistant, array $poses): void
    {
        foreach ($poses as $poseData) {
            $pose = $assistant->poses()->create([
                ...Arr::only($poseData, ['name', 'posture', 'restricted', 'hold']),
                'vrm_blendshapes' => Pose::normalizeBlendshapes($poseData['vrm_blendshapes'] ?? null),
            ]);

            if (isset($poseData['animation'])) {
                $this->storePoseAnimation->handle($pose, $poseData['animation']);
            }
        }
    }
}

<?php

namespace App\Http\Controllers\Api\World\Regions;

use App\Actions\StoreUploadedFile;
use App\Actions\World\Quests\FindQuestReferences;
use App\Actions\World\Regions\ParseEnvironmentLayout;
use App\Actions\World\Regions\ReconcilePassages;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\StoreRegionRequest;
use App\Http\Requests\World\UpdateRegionRequest;
use App\Http\Resources\World\RegionResource;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class RegionController extends Controller
{
    public function __construct(
        private readonly ParseEnvironmentLayout $parseEnvironmentLayout,
        private readonly StoreUploadedFile $storeUploadedFile,
    ) {}

    public function store(StoreRegionRequest $request, World $world): JsonResponse
    {
        Gate::authorize('update', $world);

        $environment = $request->file('environment');
        $parsed = $this->parseEnvironmentLayout->handle($environment->get());
        $region = $this->storeUploadedFile->saving($environment, $this->environmentDirectory($request), fn (string $path): Region => $world->regions()->create([
            ...$this->details($request->validated()),
            ...$this->environmentAttributes($environment, $path, $parsed['layout']),
        ]));

        return response()->json([...(new RegionResource($region))->resolve(), 'layoutWarnings' => $parsed['warnings']], 201);
    }

    public function show(World $world, Region $region): JsonResponse
    {
        Gate::authorize('view', $world);

        return response()->json((new RegionResource($region->load(['cardImage', 'portraitImage', 'track', 'passageLinks.targetRegion', 'activityTerms'])))->resolve());
    }

    public function update(UpdateRegionRequest $request, World $world, Region $region, ReconcilePassages $reconcilePassages): JsonResponse
    {
        Gate::authorize('update', $world);

        $environment = $request->file('environment');
        $parsed = $environment === null ? null : $this->parseEnvironmentLayout->handle($environment->get());
        $save = fn (array $environmentAttributes = []): array => DB::transaction(function () use ($request, $region, $reconcilePassages, $environmentAttributes): array {
            $region->update([...$this->details($request->validated()), ...$environmentAttributes]);

            return $reconcilePassages->handle($region);
        });

        $removedLinks = $environment === null ? $save() : $this->storeUploadedFile->saving(
            $environment,
            $this->environmentDirectory($request),
            fn (string $path): array => $save($this->environmentAttributes($environment, $path, $parsed['layout'])),
            $region->environment_disk,
            $region->environment_path,
        );

        return response()->json([
            ...(new RegionResource($region->fresh(['cardImage', 'portraitImage', 'track', 'passageLinks.targetRegion'])))->resolve(),
            'layoutWarnings' => $parsed['warnings'] ?? [],
            'removedLinks' => $removedLinks,
        ]);
    }

    public function destroy(World $world, Region $region, FindQuestReferences $findQuestReferences): JsonResponse
    {
        Gate::authorize('update', $world);
        $findQuestReferences->ensureRegionUnused($region);

        DB::transaction(function () use ($world, $region): void {
            if ($world->spawn_region_id === $region->id) {
                $world->update(['spawn_region_id' => null, 'spawn_passage_id' => null]);
            }
            $region->delete();
        });

        return response()->json(status: 204);
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function details(array $validated): array
    {
        return [
            'name' => $validated['name'],
            'slug' => $validated['slug'],
            'description' => $validated['description'],
            'assistant_context_prompt' => $validated['assistantContextPrompt'],
            'npc_context_prompt' => $validated['npcContextPrompt'],
            'settings' => $validated['settings'] ?? null,
        ];
    }

    private function environmentDirectory(Request $request): string
    {
        return "worlds/{$request->user()->id}";
    }

    /**
     * @param  array<string, mixed>  $layout
     * @return array<string, mixed>
     */
    private function environmentAttributes(UploadedFile $environment, string $path, array $layout): array
    {
        return [
            'environment_disk' => 'public',
            'environment_path' => $path,
            'environment_original_name' => $environment->getClientOriginalName(),
            'layout' => $layout,
        ];
    }
}

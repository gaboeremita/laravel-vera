<?php

namespace App\Http\Controllers\Api\World\Residents;

use App\Actions\CreateAssistant;
use App\Actions\DeleteAssistantAssets;
use App\Actions\World\Quests\FindQuestReferences;
use App\Enums\AssistantKind;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\StoreNpcRequest;
use App\Http\Resources\Assistants\AssistantSummaryResource;
use App\Models\Assistants\Assistant;
use App\Models\World\Residents\WorldResident;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NpcController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $npcs = $request->user()->assistants()->where('kind', AssistantKind::WorldNpc)->with(['vrm', 'cardImage'])->get();

        return response()->json(AssistantSummaryResource::collection($npcs));
    }

    public function store(StoreNpcRequest $request, CreateAssistant $createAssistant): JsonResponse
    {
        return response()->json($createAssistant->handle($request->user(), AssistantKind::WorldNpc, $request->validated()), 201);
    }

    public function show(Request $request, Assistant $npc): JsonResponse
    {
        return response()->json($this->npcFor($request, $npc));
    }

    public function update(Request $request, Assistant $npc): JsonResponse
    {
        $npc = $this->npcFor($request, $npc);
        $npc->update($request->validate(['name' => ['required', 'string', 'max:255'], 'description' => ['nullable', 'string'], 'prompt' => ['nullable', 'array'], 'archive_id' => ['nullable', 'integer', 'exists:archives,id']]));

        return response()->json($npc->fresh());
    }

    public function destroy(Request $request, Assistant $npc, DeleteAssistantAssets $deleteAssistantAssets, FindQuestReferences $findQuestReferences): JsonResponse
    {
        $this->npcFor($request, $npc);
        WorldResident::with(['world', 'assistant'])->where('assistant_id', $npc->id)->get()
            ->each(fn (WorldResident $resident) => $findQuestReferences->ensureResidentUnused($resident));
        $deleteAssistantAssets->handle($npc);

        return response()->json(status: 204);
    }

    private function npcFor(Request $request, Assistant $assistant): Assistant
    {
        abort_unless($assistant->kind === AssistantKind::WorldNpc && $assistant->users()->whereKey($request->user())->exists(), 404);

        return $assistant;
    }
}

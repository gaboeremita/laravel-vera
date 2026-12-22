<?php

namespace App\Http\Controllers\Api\Assistants;

use App\Actions\Assistants\CreateAssistant;
use App\Actions\Assistants\DeleteAssistantAssets;
use App\Actions\Assistants\RenameSentiment;
use App\Actions\Assistants\SavePickedNames;
use App\Enums\AssistantKind;
use App\Helpers\SentimentDefinitions;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assistants\StoreAssistantRequest;
use App\Http\Requests\Assistants\UpdateAssistantRequest;
use App\Http\Resources\Assistants\AssistantResource;
use App\Http\Resources\Assistants\AssistantSummaryResource;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class AssistantController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $withUser = fn ($query) => $query->whereMorphedTo('owner', $request->user());
        $assistants = $request->user()->assistants()
            ->where('kind', AssistantKind::Assistant)
            ->with(['cardImage', 'vrm', 'emotions' => fn ($query) => $query->where('name', 'default')->with('image')])
            ->withCount(['receivedConversations as conversations_count' => $withUser])
            ->withMax(['receivedConversations as last_activity' => $withUser], 'updated_at')
            ->get();

        return response()->json(AssistantSummaryResource::collection($assistants));
    }

    public function show(AssistantUser $assistantUser): JsonResponse
    {
        return response()->json((new AssistantResource($assistantUser->assistant->load(['vrm', 'cardImage', 'emotions.image', 'poses.animationFile'])))->resolve());
    }

    public function store(StoreAssistantRequest $request, CreateAssistant $createAssistant): JsonResponse
    {
        return response()->json($createAssistant->handle($request->user(), AssistantKind::Assistant, $request->validated()), 201);
    }

    public function update(UpdateAssistantRequest $request, AssistantUser $assistantUser, RenameSentiment $renameSentiment, SavePickedNames $savePickedNames): JsonResponse
    {
        $assistant = $assistantUser->assistant;
        $validated = $request->validated();
        $attributes = Arr::except($validated, ['sentimentDefinitions', 'agent_config', 'tools']);

        if (isset($validated['sentimentDefinitions'])) {
            $attributes['sentiment_definitions'] = SentimentDefinitions::toStore($validated['sentimentDefinitions']);
        }
        if (isset($validated['agent_config']['termRules'])) {
            $attributes['agent_config'] = [
                ...($assistant->agent_config ?? []),
                'termRules' => [...($assistant->agent_config['termRules'] ?? []), ...$validated['agent_config']['termRules']],
            ];
        }

        DB::transaction(function () use ($assistant, $validated, $attributes, $renameSentiment, $savePickedNames): void {
            $renameSentiment->handle($assistant, $validated['sentimentDefinitions'] ?? []);
            $assistant->update($attributes);
            if (isset($validated['tools'])) {
                $savePickedNames->handle($assistant->tools(), $validated['tools']);
            }
        });

        return response()->json($assistant);
    }

    public function destroy(AssistantUser $assistantUser, DeleteAssistantAssets $deleteAssistantAssets): JsonResponse
    {
        $deleteAssistantAssets->handle($assistantUser->assistant);

        return response()->json(['message' => 'Assistant deleted']);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Actions\Archives\AcceptDraft;
use App\Actions\Archives\StartAllDrafting;
use App\Actions\Archives\StartDrafting;
use App\Http\Controllers\Controller;
use App\Http\Requests\AcceptDraftRequest;
use App\Http\Resources\Archives\DraftResource;
use App\Models\Archives\Archive;
use Illuminate\Http\JsonResponse;

/**
 * The entries drafted from a document, which the user accepts or rejects.
 */
class DraftController extends Controller
{
    public function index(Archive $archive, int $document): JsonResponse
    {
        $document = $archive->documents()->findOrFail($document);
        $drafts = $document->drafts()->withClosestEntry($archive)->orderBy('part')->orderBy('id')->get();

        return response()->json(DraftResource::collection($drafts->each->setRelation('document', $document)));
    }

    /**
     * Starts drafting the document's entries in the background.
     */
    public function store(Archive $archive, int $document, StartDrafting $startDrafting): JsonResponse
    {
        $startDrafting->handle($archive->documents()->findOrFail($document));

        return response()->json(['message' => 'Drafting started'], 202);
    }

    /**
     * Starts drafting the entries of every document that has no drafting done
     * or under way.
     */
    public function storeAll(Archive $archive, StartAllDrafting $startAllDrafting): JsonResponse
    {
        return response()->json($startAllDrafting->handle($archive), 202);
    }

    public function accept(AcceptDraftRequest $request, Archive $archive, int $document, int $draft, AcceptDraft $acceptDraft): JsonResponse
    {
        $validated = $request->validated();
        $replacedId = $validated['replacedEntryId'] ?? null;

        $acceptDraft->handle(
            $archive,
            $archive->documents()->findOrFail($document)->drafts()->findOrFail($draft),
            $validated,
            $replacedId === null ? null : $archive->entries()->findOrFail($replacedId),
        );

        return response()->json(['message' => 'Draft accepted']);
    }

    public function destroy(Archive $archive, int $document, int $draft): JsonResponse
    {
        $archive->documents()->findOrFail($document)->drafts()->findOrFail($draft)->delete();

        return response()->json(['message' => 'Draft rejected']);
    }
}

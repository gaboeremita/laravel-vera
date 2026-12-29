<?php

namespace App\Http\Controllers\Api;

use App\Actions\Archives\BuildArchiveFile;
use App\Actions\Archives\SaveArchive;
use App\Actions\Archives\SearchArchiveEntries;
use App\Http\Controllers\Controller;
use App\Http\Requests\SaveArchiveRequest;
use App\Http\Resources\Archives\ArchiveResource;
use App\Models\Ai\AiModel;
use App\Models\Archives\Archive;
use App\Rules\OwnProviderModel;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ArchiveController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(ArchiveResource::collection($user->archives()
            ->withCount(['entries', 'documents'])
            ->with(['assistants' => fn (HasMany $assistants) => $assistants->whereHas('users', fn (Builder $users) => $users->whereKey($user->id))->orderBy('name')])
            ->orderBy('name')
            ->orderBy('id')
            ->get()));
    }

    public function show(Archive $archive): JsonResponse
    {
        return response()->json($archive->load('entries.tags'));
    }

    public function store(SaveArchiveRequest $request, SaveArchive $saveArchive): JsonResponse
    {
        return response()->json($saveArchive->handle($request->user()->archives()->make(), $request->validated()));
    }

    public function update(SaveArchiveRequest $request, Archive $archive, SaveArchive $saveArchive): JsonResponse
    {
        return response()->json($saveArchive->handle($archive, $request->validated()));
    }

    /**
     * Sets the model that drafts entries from the archive's documents.
     */
    public function updateDraftingModel(Request $request, Archive $archive): JsonResponse
    {
        $validated = $request->validate([
            'draftingModelId' => ['present', 'nullable', 'bail', 'integer', new OwnProviderModel(AiModel::class, $request->user()), Rule::exists(AiModel::class, 'id')->where('supports_tools', true)],
        ]);
        $archive->forceFill(['drafting_model_id' => $validated['draftingModelId']])->save();

        return response()->json(['draftingModelId' => $archive->drafting_model_id]);
    }

    /**
     * Its entries and documents go with it, and the assistants that used it
     * are left without an archive.
     */
    public function destroy(Archive $archive): JsonResponse
    {
        $archive->delete();

        return response()->json(['message' => 'Archive deleted']);
    }

    /**
     * Search an archive's entries by keyword and semantic similarity.
     */
    public function search(Request $request, Archive $archive, SearchArchiveEntries $searchArchiveEntries): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'min:2'],
        ]);

        return response()->json([
            'results' => $searchArchiveEntries->handle($archive->id, $validated['q']),
        ]);
    }

    /**
     * Export an archive and its entries as a Markdown file.
     */
    public function export(Archive $archive, BuildArchiveFile $buildArchiveFile): StreamedResponse
    {
        return response()->streamDownload(
            fn () => print $buildArchiveFile->handle($archive->load('entries.tags')),
            (Str::slug($archive->name) ?: 'archive').'.md',
            ['Content-Type' => 'text/markdown; charset=UTF-8'],
        );
    }
}

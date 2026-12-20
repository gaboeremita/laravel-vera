<?php

namespace App\Http\Controllers\Api;

use App\Actions\Archives\ReadMarkdownFiles;
use App\Actions\Archives\SaveDocuments;
use App\Http\Controllers\Controller;
use App\Http\Requests\AddDocumentsRequest;
use App\Http\Resources\Archives\DocumentResource;
use App\Models\Archives\Archive;
use Illuminate\Http\JsonResponse;

/**
 * The documents of an archive.
 */
class DocumentController extends Controller
{
    public function index(Archive $archive): JsonResponse
    {
        return response()->json(DocumentResource::collection($archive->documents()
            ->select(['id', 'name', 'updated_at', 'drafting_status', 'drafting_error'])
            ->selectRaw('octet_length(content) as size')
            ->withCount('drafts')
            ->orderBy('name')
            ->get()));
    }

    public function show(Archive $archive, int $document): JsonResponse
    {
        return response()->json(new DocumentResource($archive->documents()->findOrFail($document)));
    }

    public function store(AddDocumentsRequest $request, Archive $archive, ReadMarkdownFiles $readMarkdownFiles, SaveDocuments $saveDocuments): JsonResponse
    {
        ['contents' => $contents, 'skipped' => $skipped] = $readMarkdownFiles->handle($request->validated('files'));
        $saveDocuments->handle($archive, $contents, $request->boolean('replacesAll'));

        return response()->json(['saved' => count($contents), 'skipped' => $skipped], 201);
    }

    public function destroy(Archive $archive, int $document): JsonResponse
    {
        $archive->documents()->findOrFail($document)->delete();

        return response()->json(['message' => 'Document deleted']);
    }
}

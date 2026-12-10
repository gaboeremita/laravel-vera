<?php

namespace App\Http\Controllers\Api;

use App\Actions\Archives\BuildArchiveFile;
use App\Actions\Archives\SaveArchive;
use App\Actions\Archives\SearchArchiveEntries;
use App\Http\Controllers\Controller;
use App\Http\Requests\SaveArchiveRequest;
use App\Models\Archives\Archive;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ArchiveController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json($request->user()->archives()->get(['id', 'name']));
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

<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Actions\Sources\FindProgramRequests;
use App\Actions\Sources\FindSources;
use App\Http\Controllers\Controller;
use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use Illuminate\Http\JsonResponse;

class SourceController extends Controller
{
    /**
     * A source as the assistant read it, with the data a program had available
     * and the passage of the document an entry was written from.
     */
    public function show(AssistantUser $assistantUser, Conversation $conversation, string $source, FindSources $findSources, FindProgramRequests $findProgramRequests): JsonResponse
    {
        $found = $findSources->handle($conversation, [$source])->get($source) ?? abort(404);

        return response()->json([
            'id' => $found->id,
            'name' => $found->name,
            'request' => (object) $found->request,
            'contents' => $found->contents,
            'document' => $found->document,
            'programRequests' => $findProgramRequests->handle($conversation, $found->id),
            'passage' => ArchiveEntry::citedAs($found->id)->whereRelation('archive', 'user_id', $assistantUser->user_id)->value('excerpt'),
        ]);
    }
}

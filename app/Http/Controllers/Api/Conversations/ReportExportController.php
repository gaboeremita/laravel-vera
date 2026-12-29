<?php

namespace App\Http\Controllers\Api\Conversations;

use App\Actions\Reports\RequestReportExport;
use App\Enums\ReportExportStatus;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\Message;
use App\Models\Conversations\ReportExport;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportExportController extends Controller
{
    public function store(AssistantUser $assistantUser, Conversation $conversation, Message $message, RequestReportExport $exports): JsonResponse
    {
        abort_unless($conversation->world_session_id === null && $message->isDeliveredReport(), 404);

        return response()->json($exports->forReport($message)->payload());
    }

    public function show(AssistantUser $assistantUser, Conversation $conversation, ReportExport $reportExport): JsonResponse
    {
        return response()->json($reportExport->payload());
    }

    public function download(AssistantUser $assistantUser, Conversation $conversation, ReportExport $reportExport): StreamedResponse
    {
        abort_unless($reportExport->status === ReportExportStatus::Ready && $reportExport->disk !== 'public', 404);

        $storage = Storage::disk($reportExport->disk);
        abort_unless($storage->exists($reportExport->path()), 404);

        return $storage->download($reportExport->path(), $reportExport->filename(), [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function retry(AssistantUser $assistantUser, Conversation $conversation, ReportExport $reportExport, RequestReportExport $exports): JsonResponse
    {
        $exports->retry($reportExport);

        return response()->json($reportExport->payload());
    }
}

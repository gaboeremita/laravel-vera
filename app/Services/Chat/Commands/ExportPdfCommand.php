<?php

namespace App\Services\Chat\Commands;

use App\Actions\Reports\RequestReportExport;
use App\Contracts\ChatCommand;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\DTOs\ToolCallRequest;
use App\Enums\AssistantMode;
use App\Exceptions\ChatTurnRejected;
use App\Services\AgentLoop\Tools\ExportReportPdfTool;
use App\Services\Chat\ChatTurnRunner;
use App\Services\Chat\StoreUserMessage;
use RuntimeException;

class ExportPdfCommand implements ChatCommand
{
    public function __construct(
        private readonly ChatTurnRunner $runner,
        private readonly StoreUserMessage $storeUserMessage,
        private readonly RequestReportExport $exports,
    ) {}

    public function name(): string
    {
        return '/export-pdf';
    }

    public function handle(IncomingChatMessage $message, string $argument): ChatTurnReply
    {
        if ($message->world !== null || $message->conversation->world_session_id !== null) {
            throw new ChatTurnRejected('PDF export is available in assistant conversations.');
        }

        if ($argument !== '') {
            if ($message->assistantUser->assistant->mode !== AssistantMode::Agent) {
                throw new ChatTurnRejected('Creating a report for PDF export requires an assistant in agent mode.');
            }

            return $this->runner->run($message->withOpeningCall(ToolCallRequest::fromApp(ExportReportPdfTool::NAME, ['mode' => 'new'])));
        }

        try {
            $report = $this->exports->find($message->conversation);
        } catch (RuntimeException $e) {
            throw new ChatTurnRejected($e->getMessage());
        }

        $question = $this->storeUserMessage->handle($message);

        return new ChatTurnReply($message->conversation, null, userContent: $question->content, details: [
            'userMessageId' => $question->id,
            'reportExport' => $this->exports->forReport($report)->payload(),
        ]);
    }
}

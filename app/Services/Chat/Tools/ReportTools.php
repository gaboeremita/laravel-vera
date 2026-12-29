<?php

namespace App\Services\Chat\Tools;

use App\Actions\Reports\FindReportCorrections;
use App\Actions\Reports\RequestReportExport;
use App\Contracts\ToolProvider;
use App\DTOs\ChatTurnContext;
use App\Enums\AssistantMode;
use App\Services\AgentLoop\Tools\DeliverReportTool;
use App\Services\AgentLoop\Tools\ExportReportPdfTool;

class ReportTools implements ToolProvider
{
    public function __construct(
        private readonly FindReportCorrections $corrections,
        private readonly RequestReportExport $exports,
    ) {}

    public function tools(ChatTurnContext $turn): array
    {
        if ($turn->assistant->mode !== AssistantMode::Agent || ! $turn->supportsTools() || $turn->world() !== null) {
            return [];
        }

        return [
            new DeliverReportTool($this->corrections, $turn->conversation()),
            new ExportReportPdfTool($this->exports, $turn->reportQuestion()),
        ];
    }
}

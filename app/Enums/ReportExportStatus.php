<?php

namespace App\Enums;

enum ReportExportStatus: string
{
    case WaitingForReport = 'waiting_for_report';
    case Queued = 'queued';
    case Ready = 'ready';
    case Failed = 'failed';
}

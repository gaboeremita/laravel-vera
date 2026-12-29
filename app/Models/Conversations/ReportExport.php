<?php

namespace App\Models\Conversations;

use App\Enums\ReportExportStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable(['request_message_id', 'report_message_id', 'status', 'disk', 'title', 'size'])]
class ReportExport extends Model
{
    protected function casts(): array
    {
        return ['status' => ReportExportStatus::class];
    }

    public function reportMessage(): BelongsTo
    {
        return $this->belongsTo(Message::class);
    }

    public function path(): string
    {
        return "report-exports/{$this->id}.pdf";
    }

    public function filename(): string
    {
        return (Str::slug($this->title ?? '') ?: 'report').'.pdf';
    }

    /**
     * @return array{id: int, reportMessageId: ?int, status: string, title: ?string, filename: string, size: ?int, createdAt: ?string}
     */
    public function payload(): array
    {
        return [
            'id' => $this->id,
            'reportMessageId' => $this->report_message_id,
            'status' => $this->status->value,
            'title' => $this->title,
            'filename' => $this->filename(),
            'size' => $this->size,
            'createdAt' => $this->status === ReportExportStatus::Ready ? $this->updated_at->toJSON() : null,
        ];
    }
}

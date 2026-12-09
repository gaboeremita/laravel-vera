<?php

namespace App\Models\World\Inventory;

use Database\Factories\World\Inventory\CreditTransactionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\World\Sessions\WorldSession;

#[Fillable(['world_session_id', 'from_inventory_id', 'to_inventory_id', 'from_name', 'to_name', 'amount', 'reason', 'by_creator'])]
class CreditTransaction extends Model
{
    /** @use HasFactory<CreditTransactionFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['amount' => 'integer', 'by_creator' => 'boolean'];
    }

    public function worldSession(): BelongsTo
    {
        return $this->belongsTo(WorldSession::class);
    }
}

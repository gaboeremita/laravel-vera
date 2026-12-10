<?php

namespace App\Http\Requests\World\Inventory;

use App\Actions\Assistants\CheckToolCallingSupport;
use App\Enums\AssistantKind;
use App\Models\World\Residents\WorldResident;
use Illuminate\Validation\Validator;

class UpdateResidentStartingInventoryRequest extends StartingInventoryRequest
{
    protected function allowsUnlimited(): bool
    {
        return true;
    }

    protected function itemFlag(): ?string
    {
        return 'forSale';
    }

    protected function holdsCredits(): bool
    {
        return false;
    }

    /**
     * @return array<int, callable>
     */
    public function after(CheckToolCallingSupport $checkToolCallingSupport): array
    {
        return [
            function (Validator $validator) use ($checkToolCallingSupport): void {
                if ($validator->errors()->isNotEmpty() || $this->input('items') === []) {
                    return;
                }

                /** @var WorldResident $resident */
                $resident = $this->route('resident');
                if ($resident->assistant->kind === AssistantKind::WorldNpc && ! $checkToolCallingSupport->handle($resident->assistant, $this->user())) {
                    $validator->errors()->add('items', "{$resident->assistant->name}'s model can't call tools, so they could never give or ask for anything. Choose a model with tool calling for them to hold items.");
                }
            },
        ];
    }
}

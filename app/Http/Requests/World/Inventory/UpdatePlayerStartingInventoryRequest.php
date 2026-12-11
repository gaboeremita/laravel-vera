<?php

namespace App\Http\Requests\World\Inventory;

class UpdatePlayerStartingInventoryRequest extends StartingInventoryRequest
{
    protected function allowsUnlimited(): bool
    {
        return false;
    }

    protected function itemFlag(): ?string
    {
        return null;
    }
}

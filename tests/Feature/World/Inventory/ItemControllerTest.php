<?php

use App\Models\Archives\Archive;
use App\Models\Archives\ArchiveEntry;
use App\Models\Assistants\Assistant;
use App\Models\User;
use App\Models\World\Activities\ActivityTerms;
use App\Models\World\Inventory\InventoryItem;
use App\Models\World\Inventory\Item;
use App\Models\World\Inventory\StartingInventory;
use App\Models\World\Inventory\StartingInventoryItem;
use App\Models\World\Regions\Region;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

function itemPayload(array $overrides = []): array
{
    return [
        'name' => 'Iron key',
        'description' => 'A heavy key with a ring worn smooth.',
        'basePrice' => 12,
        'contents' => null,
        'useRequirement' => null,
        'consumedOnUse' => false,
        'releasesCredits' => 0,
        'releasesItems' => [],
        ...$overrides,
    ];
}

it('creates, lists, updates and deletes items of a world', function () {
    [$user, , , $region] = worldStateScenario();

    $id = $this->actingAs($user)->postJson(route('worlds.items.store', $region->world_id), itemPayload())
        ->assertCreated()
        ->assertJsonPath('name', 'Iron key')
        ->assertJsonPath('basePrice', 12)
        ->json('id');

    $this->getJson(route('worlds.items.index', $region->world_id))
        ->assertOk()
        ->assertJsonPath('0.name', 'Iron key')
        ->assertJsonPath('0.usage', 0);

    $this->patchJson(route('worlds.items.update', [$region->world_id, $id]), itemPayload(['name' => 'Brass key', 'contents' => 'Engraved: "Vault 3".']))
        ->assertOk()
        ->assertJsonPath('name', 'Brass key')
        ->assertJsonPath('contents', 'Engraved: "Vault 3".');

    $this->deleteJson(route('worlds.items.destroy', [$region->world_id, $id]))->assertNoContent();
    expect(Item::count())->toBe(0);
});

it('refuses a duplicate name and releases of another world\'s item', function () {
    [$user, , , $region] = worldStateScenario();
    worldItem($region, ['name' => 'Iron key']);
    $foreign = Item::factory()->create();

    $this->actingAs($user)->postJson(route('worlds.items.store', $region->world_id), itemPayload())
        ->assertJsonValidationErrors('name');
    $this->postJson(route('worlds.items.store', $region->world_id), itemPayload(['name' => 'Lockbox', 'releasesItems' => [['itemId' => $foreign->id, 'quantity' => 1]]]))
        ->assertJsonValidationErrors('releasesItems.0.itemId');
});

it('counts where an item is used and removes it everywhere on delete', function () {
    [$user, , , $region, , $session, $player] = inventoryScenario();
    $key = worldItem($region, ['name' => 'Iron key']);
    $lockbox = worldItem($region, ['name' => 'Lockbox', 'releases_items' => [['itemId' => $key->id, 'quantity' => 1]]]);
    InventoryItem::factory()->create(['inventory_id' => $player->id, 'item_id' => $key->id]);
    StartingInventoryItem::factory()->create(['starting_inventory_id' => StartingInventory::factory()->create(['world_id' => $region->world_id])->id, 'item_id' => $key->id]);
    $terms = ActivityTerms::factory()->withEffects(
        [['type' => 'giveItems', 'items' => [['itemId' => $key->id, 'quantity' => 1]]], ['type' => 'showText', 'text' => 'It clicks.']],
        ['all' => [['has' => ['item' => $key->id, 'atLeast' => 1]], ['credits' => ['atLeast' => 1]]]],
    )->create(['region_id' => $region->id]);

    $this->actingAs($user)->getJson(route('worlds.items.index', $region->world_id))
        ->assertJsonPath('0.name', 'Iron key')
        ->assertJsonPath('0.usage', 4);

    $this->deleteJson(route('worlds.items.destroy', [$region->world_id, $key->id]))->assertNoContent();

    expect($player->items()->count())->toBe(0)
        ->and(StartingInventoryItem::count())->toBe(0)
        ->and($terms->fresh()->responses)->toBe([['condition' => ['credits' => ['atLeast' => 1]], 'effects' => [['type' => 'showText', 'text' => 'It clicks.']]]])
        ->and($lockbox->fresh()->releases_items)->toBe([]);
});

it('hides another user\'s world items', function () {
    $region = Region::factory()->withLayout()->create();
    $item = worldItem($region);

    $this->actingAs(User::factory()->create())->getJson(route('worlds.items.index', $region->world_id))->assertForbidden();
    $this->patchJson(route('worlds.items.update', [$region->world_id, $item->id]), itemPayload())->assertForbidden();
});

it('saves the state entry and offering assistant of an item', function () {
    [$user, $assistant, , $region] = worldStateScenario();
    $entry = ArchiveEntry::factory()->create(['archive_id' => Archive::factory()->create(['user_id' => $user->id])->id]);

    $this->actingAs($user)->postJson(route('worlds.items.store', $region->world_id), itemPayload(['stateEntryId' => $entry->id, 'offeredByAssistantId' => $assistant->id]))
        ->assertCreated()
        ->assertJsonPath('stateEntryId', $entry->id)
        ->assertJsonPath('offeredByAssistantId', $assistant->id);
});

it('refuses a state entry from another user\'s archive and an offering assistant who is not a resident of the world', function () {
    [$user, , , $region] = worldStateScenario();
    $foreignEntry = ArchiveEntry::factory()->create();
    $outsider = Assistant::factory()->create();

    $this->actingAs($user)->postJson(route('worlds.items.store', $region->world_id), itemPayload(['stateEntryId' => $foreignEntry->id, 'offeredByAssistantId' => $outsider->id]))
        ->assertJsonValidationErrors(['stateEntryId', 'offeredByAssistantId']);
});

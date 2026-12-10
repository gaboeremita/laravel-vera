<?php

namespace App\Http\Controllers\Api\World\Inventory;

use App\Actions\World\Inventory\SaveStartingInventory;
use App\Enums\World\InventoryHolder;
use App\Http\Controllers\Controller;
use App\Http\Requests\World\UpdateObjectStartingInventoryRequest;
use App\Http\Requests\World\UpdatePlayerStartingInventoryRequest;
use App\Http\Requests\World\UpdateResidentStartingInventoryRequest;
use App\Http\Resources\World\StartingInventoryResource;
use App\Models\World\Inventory\StartingInventory;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class StartingInventoryController extends Controller
{
    public function index(World $world): JsonResponse
    {
        Gate::authorize('view', $world);

        $startings = $world->startingInventories()->with('items')->get();

        return response()->json([
            'player' => (new StartingInventoryResource($startings->firstWhere('holder', InventoryHolder::Player) ?? new StartingInventory(['credits' => 0])))->resolve(),
            'residents' => $startings->where('holder', InventoryHolder::Resident)
                ->mapWithKeys(fn (StartingInventory $starting) => [$starting->world_resident_id => (new StartingInventoryResource($starting))->resolve()])
                ->all(),
            'objects' => $startings->where('holder', InventoryHolder::Object)
                ->groupBy('region_id')
                ->map(fn ($inRegion) => $inRegion->mapWithKeys(fn (StartingInventory $starting) => [$starting->object_id => (new StartingInventoryResource($starting))->resolve()]))
                ->all(),
        ]);
    }

    public function updatePlayer(UpdatePlayerStartingInventoryRequest $request, World $world, SaveStartingInventory $save): JsonResponse
    {
        Gate::authorize('update', $world);

        $starting = $save->handle($world, ['holder' => InventoryHolder::Player, 'world_resident_id' => null, 'region_id' => null, 'object_id' => null], $request->credits(), $request->items());

        return response()->json((new StartingInventoryResource($starting))->resolve());
    }

    public function updateResident(UpdateResidentStartingInventoryRequest $request, World $world, WorldResident $resident, SaveStartingInventory $save): JsonResponse
    {
        Gate::authorize('update', $world);

        $starting = $save->handle($world, ['holder' => InventoryHolder::Resident, 'world_resident_id' => $resident->id, 'region_id' => null, 'object_id' => null], $request->credits(), $request->items());

        return response()->json((new StartingInventoryResource($starting))->resolve());
    }

    public function updateObject(UpdateObjectStartingInventoryRequest $request, World $world, Region $region, string $object, SaveStartingInventory $save): JsonResponse
    {
        Gate::authorize('update', $world);

        $starting = $save->handle($world, ['holder' => InventoryHolder::Object, 'world_resident_id' => null, 'region_id' => $region->id, 'object_id' => $object], $request->credits(), $request->items());

        return response()->json((new StartingInventoryResource($starting))->resolve());
    }
}

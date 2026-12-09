<?php

namespace App\Actions\World\Quests;

use App\Exceptions\World\UsedByQuests;
use App\Models\World\Facts\Fact;
use App\Models\World\Inventory\Item;
use App\Models\World\Quests\Quest;
use App\Models\World\Regions\Region;
use App\Models\World\Residents\WorldResident;
use App\Models\World\World;
use Illuminate\Support\Collection;

/**
 * Finds the quests whose definitions name a region, resident, item or fact,
 * or name another quest by where it stands or how often it was turned down,
 * so none of them can be deleted from under a quest.
 */
class FindQuestReferences
{
    /**
     * @throws UsedByQuests
     */
    public function ensureRegionUnused(Region $region): void
    {
        $this->ensureUnused($region->world, 'regions', $region->id, $region->name);
    }

    /**
     * @throws UsedByQuests
     */
    public function ensureResidentUnused(WorldResident $resident): void
    {
        $this->ensureUnused($resident->world, 'residents', $resident->id, $resident->assistant->name);
    }

    /**
     * @throws UsedByQuests
     */
    public function ensureItemUnused(Item $item): void
    {
        $this->ensureUnused($item->world, 'items', $item->id, $item->name);
    }

    /**
     * @throws UsedByQuests
     */
    public function ensureFactUnused(Fact $fact): void
    {
        $this->ensureUnused($fact->holder->world, 'facts', $fact->id, "The fact \"{$fact->topic}\"");
    }

    /**
     * @throws UsedByQuests
     */
    public function ensureQuestUnused(Quest $quest): void
    {
        $quests = $this->using($quest->world, 'quests', $quest->key)->reject(fn (Quest $other) => $other->is($quest))->values();
        if ($quests->isNotEmpty()) {
            throw new UsedByQuests("\"{$quest->title}\"", $quests);
        }
    }

    /**
     * @return Collection<int, Quest>
     */
    public function using(World $world, string $kind, int|string $id): Collection
    {
        return $world->quests()->orderBy('title')->get()
            ->filter(fn (Quest $quest) => in_array($id, $this->references($quest->definition)[$kind], true))
            ->values();
    }

    /**
     * @throws UsedByQuests
     */
    private function ensureUnused(World $world, string $kind, int $id, string $name): void
    {
        $quests = $this->using($world, $kind, $id);
        if ($quests->isNotEmpty()) {
            throw new UsedByQuests($name, $quests);
        }
    }

    /**
     * @param  array<string, mixed>  $definition
     * @return array{regions: array<int, int>, residents: array<int, int>, items: array<int, int>, facts: array<int, int>, quests: array<int, string>}
     */
    private function references(array $definition): array
    {
        $found = ['regions' => [], 'residents' => [], 'items' => [], 'facts' => [], 'quests' => []];
        $add = function (string $kind, mixed $id) use (&$found): void {
            if (is_int($id) || ($kind === 'quests' && is_string($id))) {
                $found[$kind][] = $id;
            }
        };

        $walk = function (mixed $node) use (&$walk, $add): void {
            if (! is_array($node) || $node === []) {
                return;
            }
            $kind = array_key_first($node);
            $value = $node[$kind];
            match ($kind) {
                'all', 'any' => array_map($walk, is_array($value) ? $value : []),
                'not' => $walk($value),
                'enterRegion' => $add('regions', $value),
                'enterZone', 'use' => $add('regions', $value['region'] ?? null),
                'talkTo' => $add('residents', $value),
                'residentDid' => [$add('residents', $value['resident'] ?? null), $add('regions', $value['region'] ?? null)],
                'has' => $add('items', $value['item'] ?? null),
                'knows' => $add('facts', $value),
                'acknowledged' => [$add('facts', $value['fact'] ?? null), $add('residents', $value['resident'] ?? null)],
                'sentiment', 'spentWith', 'messagesWith', 'othersInTheZone' => $add('residents', $value['resident'] ?? null),
                'gaveTo' => [$add('residents', $value['resident'] ?? null), $add('items', $value['item'] ?? null)],
                'questState', 'declinedTimes' => $add('quests', $value['quest'] ?? null),
                'giverIn' => $add('regions', $value['region'] ?? null),
                default => null,
            };
        };

        $add('residents', $definition['start']['giver'] ?? null);
        $add('residents', $definition['reward']['from']['resident'] ?? null);
        $add('regions', $definition['reward']['from']['object']['region'] ?? null);
        $walk($definition['start']['when'] ?? null);
        $walk($definition['start']['offerWhen'] ?? null);
        $walk($definition['complete'] ?? null);
        $walk($definition['fail'] ?? null);
        foreach ($definition['beats'] ?? [] as $beat) {
            $walk($beat['when'] ?? null);
            foreach ($beat['knowledge'] ?? [] as $knowledge) {
                $add('residents', $knowledge['resident'] ?? null);
            }
            foreach ($beat['grants'] ?? [] as $grant) {
                $add('residents', $grant['resident'] ?? null);
            }
            foreach ($beat['questions'] ?? [] as $question) {
                foreach ($question['residents'] ?? [] as $residentId) {
                    $add('residents', $residentId);
                }
            }
        }

        return $found;
    }
}

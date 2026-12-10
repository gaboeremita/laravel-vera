<?php

namespace App\Http\Controllers\Api\World\Creator;

use App\Actions\World\Creator\EndQuestAsCreator;
use App\Actions\World\Creator\ResetQuestAsCreator;
use App\Actions\World\Creator\SetQuestBeat;
use App\Actions\World\Creator\SetQuestFlag;
use App\Actions\World\Creator\StartQuestAsCreator;
use App\Enums\World\QuestStatus;
use App\Http\Controllers\Controller;
use App\Models\World\Quests\Quest;
use App\Models\World\Sessions\WorldSession;
use App\Models\World\World;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class CreatorQuestController extends Controller
{
    public function start(World $world, WorldSession $session, Quest $quest, StartQuestAsCreator $startQuest): Response
    {
        $startQuest->handle($session, $quest);

        return response()->noContent();
    }

    public function end(Request $request, World $world, WorldSession $session, Quest $quest, EndQuestAsCreator $endQuest): Response
    {
        $outcome = $request->validate(['outcome' => ['required', 'in:completed,failed']])['outcome'];
        $endQuest->handle($session, $quest, QuestStatus::from($outcome));

        return response()->noContent();
    }

    public function reset(World $world, WorldSession $session, Quest $quest, ResetQuestAsCreator $resetQuest): Response
    {
        $resetQuest->handle($session, $quest);

        return response()->noContent();
    }

    public function updateBeat(Request $request, World $world, WorldSession $session, Quest $quest, string $beat, SetQuestBeat $setQuestBeat): JsonResponse
    {
        $finished = $request->validate(['finished' => ['required', 'boolean']])['finished'];

        return response()->json(['undone' => $setQuestBeat->handle($session, $quest, $beat, $finished)]);
    }

    public function updateFlag(Request $request, World $world, WorldSession $session, Quest $quest, string $flag, SetQuestFlag $setQuestFlag): Response
    {
        $on = $request->validate(['on' => ['required', 'boolean']])['on'];
        $setQuestFlag->handle($session, $quest, $flag, $on);

        return response()->noContent();
    }
}

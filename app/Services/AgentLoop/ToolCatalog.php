<?php

namespace App\Services\AgentLoop;

use App\Enums\AssistantKind;

/**
 * Every tool of VERA's own that the user can pick for an assistant, as the
 * forms show them. The tools of MCP servers are listed by their servers.
 */
class ToolCatalog
{
    /**
     * Groups of tools, which can hold more groups. `agentOnly` groups only
     * work for assistants in agent mode, and a new NPC has the tools of the
     * `npcsStartWithIt` groups ticked.
     *
     * @var list<array{key: string, name: string, agentOnly: bool, npcsStartWithIt: bool, tools: list<array{name: string, label: string, description: string, warning?: string}>, groups: list<array<string, mixed>>}>
     */
    public const array GROUPS = [
        [
            'key' => 'general',
            'name' => 'General',
            'agentOnly' => true,
            'npcsStartWithIt' => false,
            'tools' => [
                ['name' => 'get_current_datetime', 'label' => 'Date and time', 'description' => 'Look up the current date and time.'],
                ['name' => 'basic_calculator', 'label' => 'Calculator', 'description' => 'Work out arithmetic.'],
                ['name' => 'search_documents', 'label' => 'Search documents', 'description' => 'Look up rules, goals and definitions in their archive. Web chat only.'],
                ['name' => 'ask_user', 'label' => 'Ask questions', 'description' => 'Ask you questions on a card with suggested answers.'],
                ['name' => 'show_chart', 'label' => 'Charts', 'description' => 'Draw a chart from your figures or from data a tool returned.'],
                ['name' => 'run_program', 'label' => 'Run programs', 'description' => 'Write and run Python programs for calculations, with read access to your data. Needs Docker. Web chat only.'],
                ['name' => 'start_subagents', 'label' => 'Subagents', 'description' => 'Split a large question among separate workers that read your data in the background. Each one makes its own model calls. Web chat only.'],
                ['name' => 'request_review', 'label' => 'Reviewer', 'description' => 'Have a separate worker check a full report against the data before you get it. Web chat only.'],
            ],
            'groups' => [],
        ],
        [
            'key' => 'media',
            'name' => 'Images and video',
            'agentOnly' => true,
            'npcsStartWithIt' => false,
            'tools' => [
                ['name' => 'generate_image', 'label' => 'Generate image', 'description' => 'Create an image and show it to you.'],
                ['name' => 'generate_video', 'label' => 'Generate video', 'description' => 'Create a short video and show it to you.'],
                ['name' => 'change_background', 'label' => 'Change background', 'description' => 'Change the background behind their 3D avatar.'],
            ],
            'groups' => [],
        ],
        [
            'key' => 'feelings',
            'name' => 'Feelings',
            'agentOnly' => false,
            'npcsStartWithIt' => true,
            'tools' => [
                ['name' => 'adjust_sentiments', 'label' => 'Adjust sentiments', 'description' => 'Change how they feel about you.'],
            ],
            'groups' => [],
        ],
        [
            'key' => 'world',
            'name' => 'World',
            'agentOnly' => false,
            'npcsStartWithIt' => true,
            'tools' => [],
            'groups' => [
                [
                    'key' => 'moving',
                    'name' => 'Moving around',
                    'agentOnly' => false,
                    'tools' => [
                        ['name' => 'where_can_i', 'label' => 'Find an activity', 'description' => 'Find where they can do something.'],
                        ['name' => 'what_is_in', 'label' => 'Look inside a place', 'description' => 'See what a place holds and what can be done there.'],
                        ['name' => 'describe', 'label' => 'Describe', 'description' => 'Read about a place or thing.'],
                        ['name' => 'go_to', 'label' => 'Go to', 'description' => 'Walk to a place, a thing or you.'],
                        ['name' => 'follow', 'label' => 'Follow', 'description' => 'Follow you around.'],
                        ['name' => 'stop', 'label' => 'Stop', 'description' => 'Stop walking or following.'],
                        ['name' => 'use', 'label' => 'Use objects', 'description' => 'Use a spot on an object, such as a stool.'],
                        ['name' => 'zone', 'label' => 'Do an activity', 'description' => 'Do an activity the place offers.'],
                        ['name' => 'swim_to_edge', 'label' => 'Swim to the edge', 'description' => 'Swim to the side of the pool.'],
                        ['name' => 'wander', 'label' => 'Wander', 'description' => 'Roam with no particular goal.'],
                        ['name' => 'plan', 'label' => 'Plan', 'description' => 'Do several steps in order, using only the tools ticked here.'],
                    ],
                    'groups' => [],
                ],
                [
                    'key' => 'people',
                    'name' => 'People and memory',
                    'agentOnly' => false,
                    'tools' => [
                        ['name' => 'talk_to', 'label' => 'Talk to someone', 'description' => 'Start talking to you or another resident.'],
                        ['name' => 'stop_conversation', 'label' => 'End a conversation', 'description' => 'End a conversation with another resident.'],
                        ['name' => 'think', 'label' => 'Think', 'description' => 'Let their mind turn to something.'],
                        ['name' => 'remember', 'label' => 'Remember', 'description' => 'Bring back a memory.'],
                    ],
                    'groups' => [],
                ],
                [
                    'key' => 'items',
                    'name' => 'Items',
                    'agentOnly' => false,
                    'tools' => [
                        ['name' => 'give', 'label' => 'Give', 'description' => 'Hand over items or credits.'],
                        ['name' => 'ask_for', 'label' => 'Ask for', 'description' => 'Ask you for items or credits.'],
                        ['name' => 'check_holds', 'label' => 'Check what you carry', 'description' => 'Check whether you carry an item.'],
                        ['name' => 'make_item', 'label' => 'Make an item', 'description' => 'Make something new, such as a painting.'],
                        ['name' => 'offer_item', 'label' => 'Offer an item', 'description' => 'Offer another resident something only they can give.'],
                        ['name' => 'answer_offer', 'label' => 'Answer an offer', 'description' => 'Accept or refuse what another resident offers.'],
                    ],
                    'groups' => [],
                ],
                [
                    'key' => 'story',
                    'name' => 'Secrets and quests',
                    'agentOnly' => false,
                    'tools' => [
                        ['name' => 'reveal', 'label' => 'Reveal secrets', 'description' => 'Tell you one of their secrets.', 'warning' => 'Quests that need one of their secrets can get stuck without it.'],
                        ['name' => 'acknowledge', 'label' => 'Learn secrets', 'description' => 'Take in something they wanted to find out.', 'warning' => 'Quests that need them to learn something can get stuck without it.'],
                        ['name' => 'offer_quest', 'label' => 'Offer quests', 'description' => 'Offer you a quest.', 'warning' => 'You can\'t get the quests they give without it.'],
                        ['name' => 'check_offer_condition', 'label' => 'Check quest conditions', 'description' => 'Check whether you are ready for a quest.', 'warning' => 'They can offer quests too early without it.'],
                        ['name' => 'grant_flag', 'label' => 'Grant progress', 'description' => 'Grant you progress in a quest.', 'warning' => 'Quests that need their approval can get stuck without it.'],
                        ['name' => 'signal_question', 'label' => 'Confirm quest questions', 'description' => 'Notice when you have done what a quest asks.', 'warning' => 'Quests that ask them to judge something can get stuck without it.'],
                    ],
                    'groups' => [],
                ],
            ],
        ],
    ];

    /**
     * The names of all of them.
     *
     * @return list<string>
     */
    public static function names(): array
    {
        return self::namesIn(self::GROUPS);
    }

    /**
     * The names a new assistant or NPC gets unless some are picked. An assistant starts without any.
     *
     * @return list<string>
     */
    public static function startingNames(AssistantKind $kind): array
    {
        return $kind === AssistantKind::WorldNpc
            ? self::namesIn(array_values(array_filter(self::GROUPS, fn (array $group): bool => $group['npcsStartWithIt'])))
            : [];
    }

    /**
     * @return list<string>
     */
    public static function namesInGroup(string $key): array
    {
        return self::namesIn(array_values(array_filter(self::GROUPS, fn (array $group): bool => $group['key'] === $key)));
    }

    /**
     * @param  list<array<string, mixed>>  $groups
     * @return list<string>
     */
    private static function namesIn(array $groups): array
    {
        return array_merge(...array_map(fn (array $group): array => [...array_column($group['tools'], 'name'), ...self::namesIn($group['groups'])], $groups));
    }
}

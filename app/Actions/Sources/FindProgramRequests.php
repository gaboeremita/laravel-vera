<?php

namespace App\Actions\Sources;

use App\Models\Conversations\Conversation;

class FindProgramRequests
{
    /**
     * What a program could have used: the requests it made, and those of the programs before it, whose
     * variables it still had. None when the result isn't a program's.
     *
     * @return list<array{function: string, arguments: array<string, mixed>, rows?: int, error?: string}>
     */
    public function handle(Conversation $conversation, string $resultId): array
    {
        $requests = [];

        foreach ($conversation->toolCalls()->whereNotNull('result.dataTrail') as ['result' => $result]) {
            ['startsEmpty' => $startsEmpty, 'requests' => $made] = $result['dataTrail'];
            $requests = [...($startsEmpty ? [] : $requests), ...$made];

            if (($result['resultId'] ?? null) === $resultId) {
                return $requests;
            }
        }

        return [];
    }
}

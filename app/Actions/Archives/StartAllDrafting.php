<?php

namespace App\Actions\Archives;

use App\Models\Archives\Archive;
use Illuminate\Validation\ValidationException;

class StartAllDrafting
{
    public function __construct(
        private readonly StartDrafting $startDrafting,
    ) {}

    /**
     * Queues the drafting of every document of an archive that has none done
     * or under way. One that can't be drafted doesn't stop the others.
     *
     * @return array{started: int, refused: int, reasons: list<string>}
     *
     * @throws ValidationException when none could start
     */
    public function handle(Archive $archive): array
    {
        $started = 0;
        $refusals = [];

        foreach ($archive->documents()->undrafted()->orderBy('name')->get() as $document) {
            try {
                $this->startDrafting->handle($document->setRelation('archive', $archive));
                $started++;
            } catch (ValidationException $e) {
                $refusals[] = $e->getMessage();
            }
        }

        $reasons = array_values(array_unique($refusals));
        if ($started === 0) {
            throw ValidationException::withMessages(['documents' => $reasons ?: ['Every document is already drafted or being drafted.']]);
        }

        return ['started' => $started, 'refused' => count($refusals), 'reasons' => $reasons];
    }
}

<?php

use App\Actions\Archives\CheckDraft;
use App\Actions\Archives\SplitDocument;
use App\Contracts\EmbeddingProvider;
use App\Models\Ai\AiModel;
use App\Models\Ai\AiProvider;
use App\Models\Archives\Archive;
use App\Models\Archives\Document;
use App\Models\Archives\Draft;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

function draftedEntries(string ...$titles): array
{
    return toolCallResponse('draft_1', 'draft_entries', ['entries' => array_map(fn (string $title) => [
        'title' => $title, 'content' => "{$title} last 30 days.", 'keywords' => ['refund'], 'tags' => ['returns'], 'excerpt' => 'Returns are accepted for 30 days.',
    ], $titles)]);
}

beforeEach(function () {
    config(['queue.default' => 'database']);
    $this->mock(EmbeddingProvider::class)->shouldReceive('embed')->andReturn(array_fill(0, 768, 0.5));
    $this->user = User::factory()->create();
    $model = AiModel::factory()->for(AiProvider::factory()->for($this->user), 'provider')->create(['supports_tools' => true]);
    $this->archive = Archive::factory()->for($this->user)->create();
    $this->archive->forceFill(['drafting_model_id' => $model->id])->save();
    $this->document = Document::factory()->for($this->archive)->create(['content' => "# Returns\n\nReturns are accepted for 30 days."]);
    $this->routeTo = fn (string $name, array $extra = []) => route("archives.documents.{$name}", ['archive' => $this->archive->id, 'document' => $this->document->id, ...$extra]);
    $this->actingAs($this->user);
    $this->draft = function (): void {
        $this->postJson(($this->routeTo)('drafts.store'))->assertAccepted();
        $this->artisan('queue:work', ['--stop-when-empty' => true]);
        $this->document->refresh();
    };
});

it('drafts entries in the background, next to the closest one in the archive', function () {
    Http::fake(['*' => Http::response(draftedEntries('Returns', 'Refunds'))]);
    $entry = $this->archive->entries()->create(['title' => 'Old returns', 'content' => 'Returns last 15 days.', 'keywords' => [], 'embedding' => array_fill(0, 768, 0.5)]);

    ($this->draft)();

    $this->getJson(($this->routeTo)('drafts.index'))->assertSuccessful()
        ->assertJsonCount(2)->assertJsonPath('0.title', 'Returns')->assertJsonPath('0.closestEntry.id', $entry->id)
        ->assertJsonPath('0.excerptFound', true)->assertJsonPath('0.unsupported', []);
    $this->getJson(($this->routeTo)('show'))->assertJsonPath('draftingStatus', 'drafted');
    expect($this->archive->entries()->count())->toBe(1);
});

it('drafts every document that has no drafting done or under way', function () {
    Http::fake(['*' => Http::response(draftedEntries('Returns'))]);
    $add = fn (?string $status, string $content = 'Text') => Document::factory()->for($this->archive)->create(['content' => $content, 'drafting_status' => $status]);
    [$failed, $drafted, $drafting, $empty] = [$add('failed'), $add('drafted'), $add('drafting'), $add(null, ' ')];
    $url = route('archives.drafts.store', ['archive' => $this->archive->id]);

    $this->postJson($url)->assertAccepted()->assertExactJson(['started' => 2, 'refused' => 1, 'reasons' => ['This document is empty.']]);
    $this->artisan('queue:work', ['--stop-when-empty' => true]);

    expect(Draft::pluck('document_id')->sort()->values()->all())->toBe([$this->document->id, $failed->id]);
    $this->postJson($url)->assertUnprocessable()->assertJsonValidationErrors(['documents' => 'This document is empty.']);
    $this->actingAs(User::factory()->create())->postJson($url)->assertNotFound();
});

it('keeps no drafts when a part fails, and pays for each part once', function () {
    $section = fn (string $title) => "# {$title}\n\n".str_repeat('word ', 2000)."\n\n";
    $this->document->update(['content' => $section('One').$section('Two')]);
    Http::fakeSequence()->push(draftedEntries('One'))->push(['error' => ['message' => 'Overloaded']]);

    ($this->draft)();

    expect($this->document)->drafting_status->value->toBe('failed')->drafting_error->toContain('Overloaded')
        ->and($this->document->drafts()->count())->toBe(0);
    Http::assertSentCount(2);
});

it('accepts a draft as the user edited it, new or in place of an entry', function () {
    [$new, $replacing] = Draft::factory()->for($this->document)->count(2)->create(['excerpt' => 'Returns are accepted for 30 days.']);
    $old = $this->archive->entries()->create(['title' => 'Old', 'content' => 'Old text', 'keywords' => []]);
    $fields = ['title' => 'Edited', 'content' => 'Edited text', 'keywords' => ['a'], 'tags' => ['returns']];

    $this->postJson(($this->routeTo)('drafts.accept', ['draft' => $new->id]), $fields)->assertSuccessful();
    $this->postJson(($this->routeTo)('drafts.accept', ['draft' => $replacing->id]), [...$fields, 'replacedEntryId' => $old->id])->assertSuccessful();

    expect($this->document->drafts()->count())->toBe(0)
        ->and($this->archive->entries()->count())->toBe(2)
        ->and($old->fresh())->title->toBe('Edited')->document_id->toBe($this->document->id)->excerpt->toBe('Returns are accepted for 30 days.');
});

it('keeps other users away from the drafts', function () {
    $draft = Draft::factory()->for($this->document)->create();
    $foreignEntry = Archive::factory()->create()->entries()->create(['title' => 'Foreign', 'content' => 'Text', 'keywords' => []]);
    $fields = ['title' => 'Mine', 'content' => 'Text'];

    $this->postJson(($this->routeTo)('drafts.accept', ['draft' => $draft->id]), [...$fields, 'replacedEntryId' => $foreignEntry->id])->assertNotFound();
    $this->actingAs(User::factory()->create());
    $this->getJson(($this->routeTo)('drafts.index'))->assertNotFound();
    $this->postJson(($this->routeTo)('drafts.store'))->assertNotFound();
    $this->postJson(($this->routeTo)('drafts.accept', ['draft' => $draft->id]), $fields)->assertNotFound();

    $this->assertModelExists($draft);
});

it('finds what a draft states without its document saying it', function () {
    $content = "# Returns\n\nOnline **orders** can be returned\nwithin 30 days at any Contoso store.";
    $draft = Draft::factory()->make(['title' => 'Online returns', 'content' => 'Orders are returned within 45 days at Contoso stores in Seattle.', 'keywords' => ['3 days'], 'excerpt' => 'Online orders can be returned within 30 days']);

    expect((new CheckDraft)->handle($draft, $content))->toBe(['excerptFound' => true, 'unsupported' => ['45', '3', 'Seattle']])
        ->and((new CheckDraft)->handle($draft->fill(['excerpt' => 'Something else']), $content)['excerptFound'])->toBeFalse();
});

it('splits a long document between sections, under the headings each part belongs to', function () {
    $text = str_repeat('word ', 1500);
    $content = "Intro\n\n# Policy\n\n## Returns\n\n{$text}\n\n## Travel\n\n{$text}\n\n```\n# not a heading\n```";

    $parts = (new SplitDocument)->handle($content);

    expect($parts)->toHaveCount(2)
        ->and($parts[0])->toStartWith("Intro\n\n# Policy")
        ->and($parts[1])->toStartWith("# Policy\n\n## Travel")->toContain('# not a heading');
});

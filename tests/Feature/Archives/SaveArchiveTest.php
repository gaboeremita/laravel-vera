<?php

use App\Jobs\EmbedArchiveEntry;
use App\Models\Archives\Archive;
use App\Models\Archives\Tag;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function () {
    Queue::fake();
    $this->user = User::factory()->create();
    $this->actingAs($this->user);
});

it('creates an archive with its entries and tags', function () {
    $this->postJson(route('archives.store'), [
        'name' => 'Harbour',
        'description' => 'Everything about the harbour.',
        'entries' => [['title' => 'Lighthouse', 'content' => 'It is red.', 'keywords' => ['light'], 'tags' => ['places', 'sea']]],
    ])->assertSuccessful()->assertJsonPath('entries.0.title', 'Lighthouse');

    $entry = $this->user->archives()->sole()->entries()->sole();
    expect($entry)->content->toBe('It is red.')->keywords->toBe(['light'])
        ->and($entry->tags->pluck('name')->sort()->values()->all())->toBe(['places', 'sea'])
        ->and(Tag::pluck('user_id')->unique()->all())->toBe([$this->user->id]);
    Queue::assertPushed(EmbedArchiveEntry::class, 1);
});

it('saves exactly the entries it is sent and embeds only the new and rewritten ones', function () {
    $archive = Archive::factory()->for($this->user)->create();
    [$kept, $rewritten, $removed] = collect(['Kept', 'Rewritten', 'Removed'])->map(fn (string $title) => $archive->entries()->create(['title' => $title, 'content' => "{$title} text", 'keywords' => []]));
    $kept->tags()->attach(Tag::create(['name' => 'old', 'user_id' => $this->user->id]));

    $this->putJson(route('archives.update', ['archive' => $archive->id]), [
        'name' => 'Renamed',
        'description' => 'New description',
        'entries' => [
            ['id' => $kept->id, 'title' => 'Kept', 'content' => 'Kept text'],
            ['id' => $rewritten->id, 'title' => 'Rewritten', 'content' => 'Another text'],
            ['title' => 'Added', 'content' => 'Added text'],
        ],
    ])->assertSuccessful()->assertJsonPath('name', 'Renamed')->assertJsonCount(3, 'entries');

    $this->assertModelMissing($removed);
    expect($kept->tags()->count())->toBe(0)
        ->and($rewritten->fresh()->content)->toBe('Another text');
    $embedded = Queue::pushed(EmbedArchiveEntry::class)->map(fn (EmbedArchiveEntry $job) => $job->entry->title)->sort()->values()->all();
    expect($embedded)->toBe(['Added', 'Rewritten']);
});

it('exports an archive as a Markdown file', function () {
    $archive = Archive::factory()->for($this->user)->create(['name' => 'Harbour Notes']);
    $archive->entries()->create(['title' => 'Lighthouse', 'content' => 'It is red.', 'keywords' => []]);

    $response = $this->get(route('archives.export', ['archive' => $archive->id]))->assertSuccessful()->assertDownload('harbour-notes.md');

    expect($response->streamedContent())->toContain('Lighthouse')->toContain('It is red.');
});

it('returns 404 for another user\'s archive', function () {
    $archive = Archive::factory()->create(['name' => 'Private']);

    $this->getJson(route('archives.show', ['archive' => $archive->id]))->assertNotFound();
    $this->getJson(route('archives.export', ['archive' => $archive->id]))->assertNotFound();
    $this->putJson(route('archives.update', ['archive' => $archive->id]), ['name' => 'Taken', 'description' => 'Taken', 'entries' => []])->assertNotFound();

    expect($archive->fresh()->name)->toBe('Private');
});

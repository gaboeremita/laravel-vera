<?php

use App\Models\Archives\Archive;
use App\Models\Archives\Document;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;

uses(RefreshDatabase::class);

/** A real upload, since a fake one takes its type from its name. */
function upload(string $name, string $content): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'upload');
    file_put_contents($path, $content);

    return new UploadedFile($path, $name, test: true);
}

function zipOf(array $files): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'zip');
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::OVERWRITE);
    foreach ($files as $name => $content) {
        $zip->addFromString($name, $content);
    }
    $zip->close();

    return new UploadedFile($path, 'company.zip', test: true);
}

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->archive = Archive::factory()->for($this->user)->create();
    $this->archive->documents()->createMany([['name' => 'returns.md', 'content' => 'Old'], ['name' => 'travel.md', 'content' => 'Trains']]);
    $this->addFiles = fn (array $files, array $fields = []) => $this->actingAs($this->user)->postJson(
        route('archives.documents.store', ['archive' => $this->archive->id]),
        ['files' => $files, 'fileCount' => count($files), 'replacesAll' => false, ...$fields],
    );
});

it('adds files, replacing the ones with the same name', function () {
    ($this->addFiles)([upload('returns.md', 'New'), upload('shipping.md', 'Seven days')])
        ->assertCreated()->assertExactJson(['saved' => 2, 'skipped' => 0]);

    expect($this->archive->documents()->pluck('content', 'name')->all())
        ->toEqual(['returns.md' => 'New', 'travel.md' => 'Trains', 'shipping.md' => 'Seven days']);
});

it('starts over with the Markdown in every folder of a compressed file', function () {
    $zip = zipOf(['returns.md' => 'New', 'políticas/año.MD' => 'Todo el año', 'logo.png' => 'x', '__MACOSX/._returns.md' => 'x']);

    ($this->addFiles)([$zip], ['replacesAll' => true])->assertCreated()->assertExactJson(['saved' => 2, 'skipped' => 1]);

    expect($this->archive->documents()->pluck('content', 'name')->all())->toEqual(['returns.md' => 'New', 'políticas/año.MD' => 'Todo el año']);
});

it('changes nothing when some file cannot be used', function (Closure $files, array $fields, string $reason) {
    ($this->addFiles)($files(), ['replacesAll' => true, ...$fields])->assertUnprocessable()->assertJsonFragment(['message' => $reason]);

    expect($this->archive->documents()->pluck('content', 'name')->all())->toEqual(['returns.md' => 'Old', 'travel.md' => 'Trains']);
})->with([
    'a damaged zip next to a good file' => [
        fn () => [upload('good.md', 'Good'), upload('bad.zip', substr(zipOf(['a.md' => random_bytes(500)])->getContent(), 0, 200))],
        [],
        '"bad.zip" couldn\'t be opened. It may be damaged or protected with a password.',
    ],
    'a file that only claims to be a zip' => [fn () => [upload('notes.zip', 'Hello')], [], '"notes.zip" isn\'t a zip or rar file.'],
    'no Markdown inside' => [fn () => [zipOf(['logo.png' => 'x'])], [], 'There are no Markdown (.md) files in there.'],
    'the same name twice' => [fn () => [upload('a.md', 'One'), zipOf(['a.md' => 'Two'])], [], 'There are two files called "a.md". Add them one at a time, or rename one.'],
    'text that is not UTF-8' => [fn () => [upload('a.md', "caf\xE9")], [], '"a.md" isn\'t saved as UTF-8 text.'],
    'files PHP dropped' => [
        fn () => [upload('a.md', 'One')],
        ['fileCount' => 21],
        "Only 1 of the 21 files arrived, so none were added. Put them in one zip or rar file, or raise max_file_uploads in PHP's settings.",
    ],
]);

it('lists the documents with their size in bytes and deletes one', function () {
    $travel = $this->archive->documents()->firstWhere('name', 'travel.md');

    $this->actingAs($this->user)->getJson(route('archives.documents.index', ['archive' => $this->archive->id]))
        ->assertSuccessful()->assertJsonPath('1.name', 'travel.md')->assertJsonPath('1.size', 6)->assertJsonMissingPath('1.content');
    $this->deleteJson(route('archives.documents.destroy', ['archive' => $this->archive->id, 'document' => $travel->id]))->assertSuccessful();

    expect($this->archive->documents()->pluck('name')->all())->toBe(['returns.md']);
});

it('keeps the documents of other archives out of reach', function () {
    $foreign = Document::factory()->create();

    $this->actingAs($this->user)->getJson(route('archives.documents.index', ['archive' => $foreign->archive_id]))->assertNotFound();
    $this->postJson(route('archives.documents.store', ['archive' => $foreign->archive_id]), [])->assertNotFound();
    $this->deleteJson(route('archives.documents.destroy', ['archive' => $this->archive->id, 'document' => $foreign->id]))->assertNotFound();

    $this->assertModelExists($foreign);
});

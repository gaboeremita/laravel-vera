<?php

use App\Actions\Assistants\DeleteAssistantAssets;
use App\Models\Assistants\AssistantUser;
use App\Models\Media\Image;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function saveBranding(AssistantUser $assistantUser, array $branding, ?User $as = null): TestResponse
{
    return test()->actingAs($as ?? $assistantUser->user)->post(
        route('settings.update', ['assistant' => $assistantUser->assistant_id]),
        ['_method' => 'PUT', 'branding' => $branding],
        ['Accept' => 'application/json'],
    );
}

function svgUpload(string $content): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'svg');
    file_put_contents($path, $content);

    return new UploadedFile($path, 'logo.svg', 'image/svg+xml', test: true);
}

it('saves the branding and keeps the other settings', function () {
    Storage::fake('public');
    $assistantUser = AssistantUser::factory()->create();
    $assistantUser->saveSettings(['theme' => 'slate']);

    saveBranding($assistantUser, [
        'name' => 'Northwind',
        'mainColor' => '#1F7BFF',
        'secondColor' => '',
        'thirdColor' => '#FF8A1F',
        'logos' => ['icon' => UploadedFile::fake()->image('icon.png'), 'logoDark' => UploadedFile::fake()->image('dark.png')],
    ])->assertOk();

    $settings = $this->getJson(route('settings.show', ['assistant' => $assistantUser->assistant_id]))
        ->assertOk()
        ->assertJsonPath('selected_theme', 'slate')
        ->assertJsonPath('branding.name', 'Northwind')
        ->assertJsonPath('branding.mainColor', '#1F7BFF')
        ->assertJsonPath('branding.secondColor', null)
        ->assertJsonPath('branding.thirdColor', '#FF8A1F')
        ->assertJsonPath('branding.logos.logo', null);
    expect($settings->json('branding.logos.icon'))->toBeString()
        ->not->toBe($settings->json('branding.logos.logoDark'));
});

it('replaces and removes one logo without touching the others', function () {
    Storage::fake('public');
    $assistantUser = AssistantUser::factory()->create();
    saveBranding($assistantUser, ['logos' => ['icon' => UploadedFile::fake()->image('first.png'), 'logo' => UploadedFile::fake()->image('logo.png')]])->assertOk();

    saveBranding($assistantUser, ['logos' => ['icon' => UploadedFile::fake()->image('second.png')]])->assertOk();
    expect(Image::pluck('original_name', 'role')->all())->toEqual(['icon' => 'second.png', 'logo' => 'logo.png']);

    saveBranding($assistantUser, ['logos' => ['icon' => '']])->assertOk()->assertJsonPath('branding.logos.icon', null);
    expect(Image::pluck('role')->all())->toBe(['logo'])
        ->and(Storage::disk('public')->allFiles())->toHaveCount(1);
});

it('stores an SVG without its scripts and outside references', function () {
    Storage::fake('public');
    $assistantUser = AssistantUser::factory()->create();

    saveBranding($assistantUser, ['logos' => ['logo' => svgUpload(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><image href="https://example.com/track.png"/><path d="M0 0L10 10"/></svg>'
    )]])->assertOk();

    $logo = Image::sole();
    expect(Storage::disk('public')->get($logo->path))
        ->toContain('M0 0L10 10')
        ->not->toContain('script')
        ->not->toContain('onload')
        ->not->toContain('example.com')
        ->and($logo->path)->toEndWith('.svg')
        ->and($logo->size)->toBe(Storage::disk('public')->size($logo->path));
});

it('saves nothing when one of the SVGs is refused', function () {
    Storage::fake('public');
    $assistantUser = AssistantUser::factory()->create();

    saveBranding($assistantUser, ['name' => 'Northwind', 'logos' => [
        'logo' => UploadedFile::fake()->image('logo.png'),
        'icon' => svgUpload('<svg xmlns="http://www.w3.org/2000/svg"><path></svg>'),
    ]])->assertUnprocessable()->assertJsonPath('message', 'logo.svg could not be read as a safe SVG.');

    expect(Image::count())->toBe(0)
        ->and($assistantUser->setting('branding'))->toBeNull();
});

it('refuses invalid branding with 422', function (array $branding, string $field) {
    Storage::fake('public');

    saveBranding(AssistantUser::factory()->create(), $branding)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with([
    'a color that is not a hex code' => [['mainColor' => 'blue'], 'branding.mainColor'],
    'a logo that is not a picture' => [fn () => ['logos' => ['logo' => UploadedFile::fake()->create('logo.pdf', 10, 'application/pdf')]], 'branding.logos.logo'],
    'an unknown logo type' => [fn () => ['logos' => ['banner' => UploadedFile::fake()->image('banner.png')]], 'branding.logos'],
]);

it('returns 404 for the branding of another user\'s assistant', function () {
    $assistantUser = AssistantUser::factory()->create();

    saveBranding($assistantUser, ['name' => 'Taken over'], User::factory()->create())->assertNotFound();

    expect($assistantUser->setting('branding'))->toBeNull();
});

it('deletes the logo files with the assistant', function () {
    Storage::fake('public');
    $assistantUser = AssistantUser::factory()->create();
    saveBranding($assistantUser, ['logos' => ['logo' => UploadedFile::fake()->image('logo.png')]])->assertOk();

    app(DeleteAssistantAssets::class)->handle($assistantUser->assistant);

    expect(Image::count())->toBe(0)
        ->and(Storage::disk('public')->allFiles())->toBe([]);
});

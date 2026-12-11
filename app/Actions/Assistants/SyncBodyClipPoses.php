<?php

namespace App\Actions\Assistants;

use App\Enums\Posture;
use App\Helpers\Glb;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class SyncBodyClipPoses
{
    /**
     * Gives an assistant whose model carries its own clips one pose per clip, named after the clip: poses for new
     * clips are added and poses whose clip the model no longer has are removed.
     *
     * @param  array<int, string>  $clipNames  from uploadedClipNames()
     */
    public function handle(Assistant $assistant, array $clipNames): void
    {
        DB::transaction(function () use ($assistant, $clipNames): void {
            $assistant->poses()->with('animationFile')->whereNotIn('name', $clipNames)->get()
                ->each(fn (Pose $pose) => $pose->deleteWithAnimation());

            $existing = $assistant->poses()->pluck('name')->all();
            foreach (array_diff($clipNames, $existing) as $name) {
                $assistant->poses()->create(['name' => $name, 'posture' => Posture::Standing->value]);
            }
        });
    }

    /**
     * The clip names of an uploaded model in the file's order, or a validation error on the upload's field when it is no readable GLB.
     *
     * @return array<int, string>
     */
    public static function uploadedClipNames(UploadedFile $model, string $field = 'vrm'): array
    {
        try {
            $animations = Glb::read($model->getRealPath())['animations'] ?? [];
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages([$field => $e->getMessage()]);
        }

        return collect($animations)
            ->map(fn (array $animation) => trim((string) ($animation['name'] ?? '')))
            ->filter(fn (string $name) => $name !== '')
            ->unique()
            ->values()
            ->all();
    }
}

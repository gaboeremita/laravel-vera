<?php

namespace App\Actions;

use App\Enums\Posture;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\Pose;
use App\Models\Assistants\PoseAnimationFile;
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
     * @param  array<int, string>  $clipNames  from clipNames()
     */
    public function handle(Assistant $assistant, array $clipNames): void
    {
        DB::transaction(function () use ($assistant, $clipNames): void {
            $gone = $assistant->poses()->with('animationFile')->whereNotIn('name', $clipNames)->get();
            foreach ($gone as $pose) {
                $animationFile = $pose->animationFile;
                $pose->delete();
                if ($animationFile) {
                    PoseAnimationFile::releaseStorage($animationFile->disk, $animationFile->path);
                }
            }

            $existing = $assistant->poses()->pluck('name')->all();
            foreach (array_diff($clipNames, $existing) as $name) {
                $assistant->poses()->create(['name' => $name, 'posture' => Posture::Standing->value]);
            }
        });
    }

    /**
     * The clip names of an uploaded model, or a validation error on the upload's field when it is no readable GLB.
     *
     * @return array<int, string>
     */
    public static function uploadedClipNames(UploadedFile $model, string $field = 'vrm'): array
    {
        try {
            return self::clipNames($model->getRealPath());
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages([$field => $e->getMessage()]);
        }
    }

    /**
     * The names of the animation clips stored in a binary glTF file, in the file's order.
     *
     * @return array<int, string>
     */
    public static function clipNames(string $path): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException('The model file could not be read.');
        }

        try {
            $header = fread($handle, 20);
            if ($header === false || strlen($header) < 20 || substr($header, 0, 4) !== 'glTF' || substr($header, 16, 4) !== 'JSON') {
                throw new RuntimeException('The model is not a binary glTF (.glb) file.');
            }
            $jsonLength = unpack('V', substr($header, 12, 4))[1];
            $json = json_decode((string) fread($handle, $jsonLength), true);
        } finally {
            fclose($handle);
        }

        if (! is_array($json)) {
            throw new RuntimeException('The model file\'s glTF data could not be parsed.');
        }

        return collect($json['animations'] ?? [])
            ->map(fn (array $animation) => trim((string) ($animation['name'] ?? '')))
            ->filter(fn (string $name) => $name !== '')
            ->unique()
            ->values()
            ->all();
    }
}

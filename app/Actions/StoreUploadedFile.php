<?php

namespace App\Actions;

use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class StoreUploadedFile
{
    private const string DISK = 'public';

    /**
     * Makes the upload the one file the relation holds, such as a world's
     * card image, replacing the file it held before.
     *
     * @param  array<string, mixed>  $attributes  added to the record of the file
     */
    public function handle(MorphOne $relation, UploadedFile $file, string $directory, array $attributes = []): Model
    {
        $previous = $relation->first();

        return $this->saving($file, $directory, fn (string $path): Model => $relation->updateOrCreate([], [
            'path' => $path,
            'disk' => self::DISK,
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'original_name' => $file->getClientOriginalName(),
            ...$attributes,
        ]), $previous?->disk, $previous?->path);
    }

    /**
     * Stores the upload and runs the callback that saves its path. The
     * replaced file is deleted once that succeeds, the upload when it fails.
     *
     * @template TResult
     *
     * @param  Closure(string): TResult  $save
     * @return TResult
     */
    public function saving(UploadedFile $file, string $directory, Closure $save, ?string $replacedDisk = null, ?string $replacedPath = null): mixed
    {
        $path = $file->store($directory, self::DISK);

        try {
            $result = $save($path);
        } catch (\Throwable $exception) {
            Storage::disk(self::DISK)->delete($path);

            throw $exception;
        }

        if ($replacedPath !== null) {
            Storage::disk($replacedDisk)->delete($replacedPath);
        }

        return $result;
    }

    /**
     * Deletes a file together with its record.
     */
    public function delete(Model $stored): void
    {
        Storage::disk($stored->disk)->delete($stored->path);
        $stored->delete();
    }
}

<?php

namespace App\Actions;

use App\Exceptions\SvgRejected;
use enshrined\svgSanitize\Sanitizer;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;

class CleanSvg
{
    /**
     * Removes scripts and references to other sites from an uploaded SVG,
     * before it is stored.
     *
     * @throws SvgRejected
     */
    public function handle(UploadedFile $file): void
    {
        $sanitizer = new Sanitizer;
        $sanitizer->removeRemoteReferences(true);
        $clean = $sanitizer->sanitize($file->getContent());

        if ($clean === false || $clean === '') {
            throw new SvgRejected("{$file->getClientOriginalName()} could not be read as a safe SVG.");
        }

        File::put($file->getRealPath(), $clean);
        clearstatcache(true, $file->getRealPath());
    }
}

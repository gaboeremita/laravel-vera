<?php

namespace App\Actions\Archives;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Normalizer;
use Symfony\Component\Finder\SplFileInfo;

/**
 * Reads the Markdown files among some uploads, also from every folder of the
 * compressed ones. An upload that can't be read whole refuses them all.
 */
class ReadMarkdownFiles
{
    private const array COMPRESSED = ['zip', 'rar'];

    /**
     * @param  list<UploadedFile>  $uploads
     * @return array{contents: array<string, string>, skipped: int} the contents by name, and how many other files there were
     *
     * @throws ValidationException
     */
    public function handle(array $uploads): array
    {
        $contents = [];
        $skipped = 0;

        foreach ($uploads as $upload) {
            $name = $upload->getClientOriginalName();
            $files = $this->isMarkdown($name) ? [$name => $upload->getContent()] : $this->extract($upload);
            $markdown = array_filter($files, $this->isMarkdown(...), ARRAY_FILTER_USE_KEY);
            $skipped += count($files) - count($markdown);

            foreach ($markdown as $path => $content) {
                $path = Normalizer::normalize($path);
                if (isset($contents[$path])) {
                    $this->refuse("There are two files called \"{$path}\". Add them one at a time, or rename one.");
                }
                $contents[$path] = $this->text($path, $content);
            }
        }

        if ($contents === []) {
            $this->refuse('There are no Markdown (.md) files in there.');
        }

        return ['contents' => $contents, 'skipped' => $skipped];
    }

    private function isMarkdown(string $name): bool
    {
        return Str::lower(pathinfo($name, PATHINFO_EXTENSION)) === 'md';
    }

    /**
     * The files inside a compressed one, by their path in it. Only the contents
     * of the Markdown ones are read.
     *
     * @return array<string, string>
     */
    private function extract(UploadedFile $upload): array
    {
        $name = $upload->getClientOriginalName();
        if (! in_array($upload->guessExtension(), self::COMPRESSED, true)) {
            $this->refuse("\"{$name}\" isn't a zip or rar file.");
        }

        $directory = sys_get_temp_dir().'/'.Str::uuid();
        File::makeDirectory($directory);

        try {
            $this->runBsdtar($name, $upload->getRealPath(), $directory);

            return collect(File::allFiles($directory))
                ->reject(fn (SplFileInfo $file) => $file->isLink())
                ->mapWithKeys(fn (SplFileInfo $file) => [$file->getRelativePathname() => $this->isMarkdown($file->getFilename()) ? $file->getContents() : ''])
                ->all();
        } finally {
            File::deleteDirectory($directory);
        }
    }

    /**
     * The locale lets bsdtar write names with accents. Files that only describe
     * others on a Mac stay plain hidden files, which are left out.
     */
    private function runBsdtar(string $name, string $path, string $directory): void
    {
        $result = Process::env(['LC_ALL' => 'C.UTF-8'])->run(['bsdtar', '--no-mac-metadata', '-xf', $path, '-C', $directory]);
        if ($result->successful()) {
            return;
        }

        Log::warning('[ReadMarkdownFiles] bsdtar could not open a file', ['file' => $name, 'exitCode' => $result->exitCode(), 'error' => Str::limit($result->errorOutput(), 1000)]);
        $this->refuse("\"{$name}\" couldn't be opened. It may be damaged or protected with a password.");
    }

    private function text(string $name, string $content): string
    {
        if (! mb_check_encoding($content, 'UTF-8') || str_contains($content, "\0")) {
            $this->refuse("\"{$name}\" isn't saved as UTF-8 text.");
        }

        return Str::chopStart($content, "\u{FEFF}");
    }

    private function refuse(string $reason): never
    {
        throw ValidationException::withMessages(['files' => $reason]);
    }
}

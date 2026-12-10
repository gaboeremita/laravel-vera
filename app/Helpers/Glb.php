<?php

namespace App\Helpers;

use RuntimeException;

class Glb
{
    private const int HEADER_LENGTH = 20;

    /**
     * The glTF data of a binary glTF file. Only the start of the file is
     * read, since the meshes and textures that follow can be large.
     *
     * @return array<string, mixed>
     *
     * @throws RuntimeException when the file is no readable GLB
     */
    public static function read(string $path): array
    {
        $file = fopen($path, 'rb');
        if ($file === false) {
            throw new RuntimeException('The model file could not be read.');
        }

        try {
            $header = (string) fread($file, self::HEADER_LENGTH);
            if (strlen($header) < self::HEADER_LENGTH || ! str_starts_with($header, 'glTF') || substr($header, 16, 4) !== 'JSON') {
                throw new RuntimeException('The model is not a binary glTF (.glb) file.');
            }
            $json = json_decode((string) stream_get_contents($file, unpack('V', $header, 12)[1]), true);
        } finally {
            fclose($file);
        }

        return is_array($json) ? $json : throw new RuntimeException('The model file\'s glTF data could not be parsed.');
    }
}

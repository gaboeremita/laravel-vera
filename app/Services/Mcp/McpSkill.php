<?php

namespace App\Services\Mcp;

use App\Models\Mcp\McpServer;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * One skill of an MCP server: a folder with instructions in SKILL.md, guides
 * they point to and Python code. It can also name files that the server shares
 * among its skills. Its name is prefixed with the server's, so
 * skills of different servers can't clash.
 */
class McpSkill
{
    private const string INSTRUCTIONS = 'SKILL.md';

    private const string CODE_FOLDER = 'scripts/';

    private const string SHARED = 'shared://';

    /**
     * @param  array{uri: string, frontmatter: array{name: string, description: string, metadata?: array<string, string>}, resources: list<array{uri: string, digest: string}>}  $listed  the skill as the server lists it
     */
    public function __construct(
        private readonly McpClient $client,
        private readonly McpServer $server,
        private readonly array $listed,
    ) {}

    /**
     * The one of the skills with the name.
     *
     * @param  list<self>  $skills
     */
    public static function named(string $name, array $skills): self
    {
        return array_find($skills, fn (self $skill): bool => $skill->name() === $name)
            ?? throw new RuntimeException("There is no skill {$name}. The skills are: ".implode(', ', array_map(fn (self $skill): string => $skill->name(), $skills)).'.');
    }

    public function name(): string
    {
        return $this->server->namePrefix().'__'.$this->listedName();
    }

    /**
     * Its name as the server lists it, without the server's.
     */
    public function listedName(): string
    {
        return $this->listed['frontmatter']['name'];
    }

    public function description(): string
    {
        return $this->listed['frontmatter']['description'];
    }

    /**
     * Whether its author marked it as work that takes many steps.
     */
    public function isLongTask(): bool
    {
        return data_get($this->listed, 'frontmatter.metadata.long-task') === 'true';
    }

    /**
     * The paths of the files to read after its instructions. Its code is left
     * out, since programs import it.
     *
     * @return list<string>
     */
    public function guides(): array
    {
        return array_values(array_filter(array_keys($this->digests()), fn (string $path): bool => $path !== self::INSTRUCTIONS && ! str_starts_with($path, self::CODE_FOLDER)));
    }

    /**
     * Its instructions, followed by the shared files it names, separated by spaces.
     */
    public function instructions(): string
    {
        $instructions = $this->read(self::INSTRUCTIONS);
        $shared = Str::of(data_get($this->listed, 'frontmatter.metadata.shared', ''))->split('/\s+/', flags: PREG_SPLIT_NO_EMPTY);

        return implode("\n\n", [$instructions, ...$shared->map($this->readShared(...))]);
    }

    /**
     * The text of one of its files, exactly as the server listed it.
     */
    public function read(string $path): string
    {
        $digest = $this->digests()[$path] ?? throw new RuntimeException("{$this->name()} has no file {$path}. Its files are: ".implode(', ', $this->guides()).'.');

        return $this->readListed($this->folder().$path, $digest);
    }

    private function readShared(string $name): string
    {
        $digest = $this->client->resources()->get(self::SHARED.$name)?->meta['vera/digest']
            ?? throw new RuntimeException("{$this->name()} needs the shared file {$name}, which its server doesn't list with a digest.");

        return $this->readListed(self::SHARED.$name, $digest);
    }

    private function readListed(string $uri, string $digest): string
    {
        $text = $this->client->readResource($uri)->content();

        if (! hash_equals($digest, 'sha256:'.hash('sha256', $text))) {
            throw new RuntimeException("The file {$uri} arrived different from the one its server lists.");
        }

        return $text;
    }

    /**
     * Its Python code, by the path a program imports it from.
     *
     * @return array<string, string>
     */
    public function modules(): array
    {
        $paths = array_filter(array_keys($this->digests()), fn (string $path): bool => str_starts_with($path, self::CODE_FOLDER) && str_ends_with($path, '.py'));

        return Arr::mapWithKeys($paths, fn (string $path): array => [Str::after($path, self::CODE_FOLDER) => $this->read($path)]);
    }

    private function folder(): string
    {
        return Str::beforeLast($this->listed['uri'], self::INSTRUCTIONS);
    }

    /**
     * @return array<string, string> the digest the server lists for each path
     */
    private function digests(): array
    {
        return Arr::mapWithKeys($this->listed['resources'], function (array $file): array {
            $path = Str::after($file['uri'], $this->folder());

            if (! str_starts_with($file['uri'], $this->folder()) || in_array('..', explode('/', $path), true)) {
                throw new RuntimeException("{$this->name()} lists a file outside its folder: {$file['uri']}.");
            }

            return [$path => $file['digest']];
        });
    }
}

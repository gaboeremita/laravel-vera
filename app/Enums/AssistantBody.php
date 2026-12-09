<?php

namespace App\Enums;

/**
 * The shape of an assistant's 3D body. A humanoid is a VRM played with humanoid animation files; a quadruped is a
 * GLB that carries its own animation clips, and lives in a world as an animal.
 */
enum AssistantBody: string
{
    case Humanoid = 'humanoid';
    case Quadruped = 'quadruped';

    /**
     * The file extension of the body's model and its low-detail version.
     */
    public function modelExtension(): string
    {
        return match ($this) {
            self::Humanoid => 'vrm',
            self::Quadruped => 'glb',
        };
    }

    /**
     * Whether the model file carries the body's animation clips, each of which becomes one of its poses.
     */
    public function carriesClips(): bool
    {
        return match ($this) {
            self::Humanoid => false,
            self::Quadruped => true,
        };
    }

    /**
     * Whether it talks in words; one that does not answers with sounds and actions, and is never voiced.
     */
    public function speaks(): bool
    {
        return match ($this) {
            self::Humanoid => true,
            self::Quadruped => false,
        };
    }

    /**
     * Whether it uses objects, seats, zone activities and water.
     */
    public function usesObjects(): bool
    {
        return match ($this) {
            self::Humanoid => true,
            self::Quadruped => false,
        };
    }

    /**
     * Whether it holds, gives, sells and asks for items, and offers or takes part in quests.
     */
    public function trades(): bool
    {
        return match ($this) {
            self::Humanoid => true,
            self::Quadruped => false,
        };
    }
}

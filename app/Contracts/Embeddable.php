<?php

namespace App\Contracts;

/**
 * A model found by its meaning, which its `embedding` column holds.
 */
interface Embeddable
{
    public function embeddingText(): string;
}

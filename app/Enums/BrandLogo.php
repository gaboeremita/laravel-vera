<?php

namespace App\Enums;

enum BrandLogo: string
{
    case Logo = 'logo';
    case LogoDark = 'logoDark';
    case Icon = 'icon';
    case IconDark = 'iconDark';
    case Wordmark = 'wordmark';
    case WordmarkDark = 'wordmarkDark';
}

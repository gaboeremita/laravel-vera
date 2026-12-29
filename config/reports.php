<?php

return [
    'disk' => env('REPORT_PDF_DISK', 'local'),
    'node' => env('REPORT_PDF_NODE_BINARY', 'node'),
    'chrome' => env('REPORT_PDF_CHROME_BINARY'),
];

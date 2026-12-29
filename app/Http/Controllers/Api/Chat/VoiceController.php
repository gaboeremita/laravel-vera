<?php

namespace App\Http\Controllers\Api\Chat;

use App\Actions\Voice\SynthesizeSpeech;
use App\Contracts\SttProvider;
use App\Http\Controllers\Controller;
use App\Models\Assistants\AssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VoiceController extends Controller
{
    public function transcribe(Request $request, AssistantUser $assistantUser, SttProvider $stt): JsonResponse
    {
        $validated = $request->validate([
            // PHP reports a browser's webm and mp4 recordings as video, even with only sound in them.
            'audio' => ['required', 'file', 'max:10480', 'mimetypes:audio/wav,audio/x-wav,audio/webm,audio/ogg,audio/mpeg,audio/mp4,video/webm,video/mp4'],
        ]);

        $audio = file_get_contents($validated['audio']->getRealPath());

        abort_if($audio === false, 422, 'Failed to read uploaded audio');

        return response()->json(['text' => $stt->transcribe($audio)]);
    }

    public function synthesize(Request $request, AssistantUser $assistantUser, SynthesizeSpeech $synthesizeSpeech): Response
    {
        abort_unless($assistantUser->assistant->body->speaks(), 422, 'This assistant answers with sounds and actions, and has no voice.');

        $validated = $request->validate([
            'text' => ['required', 'string'],
            'instructions' => ['sometimes', 'nullable', 'string'],
        ]);

        $speech = $synthesizeSpeech->handle($assistantUser, $validated['text'], $validated['instructions'] ?? null);

        return response($speech->audio, 200)->header('Content-Type', $speech->contentType);
    }
}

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
            'audio' => ['required', 'file', 'max:10480', 'mimetypes:audio/wav,audio/x-wav,audio/webm,audio/ogg,audio/mpeg,audio/mp4'],
        ]);

        $audio = file_get_contents($validated['audio']->getRealPath());

        if ($audio === false) {
            return response()->json(['message' => 'Failed to read uploaded audio'], 422);
        }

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

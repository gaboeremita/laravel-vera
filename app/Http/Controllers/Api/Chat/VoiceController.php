<?php

namespace App\Http\Controllers\Api\Chat;

use App\Actions\Voice\SynthesizeSpeech;
use App\Contracts\SttProvider;
use App\Http\Controllers\Controller;
use App\Traits\ResolvesAssistantUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VoiceController extends Controller
{
    use ResolvesAssistantUser;

    public function transcribe(Request $request, int $assistant, SttProvider $stt): JsonResponse
    {
        $this->resolveAssistantUser($request, $assistant);

        $validated = $request->validate([
            'audio' => ['required', 'file', 'max:10480', 'mimetypes:audio/wav,audio/x-wav,audio/webm,audio/ogg,audio/mpeg,audio/mp4'],
        ]);

        $audio = file_get_contents($validated['audio']->getRealPath());

        if ($audio === false) {
            return response()->json(['message' => 'Failed to read uploaded audio'], 422);
        }

        try {
            $text = $stt->transcribe($audio);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['text' => $text]);
    }

    public function synthesize(Request $request, int $assistant, SynthesizeSpeech $synthesizeSpeech): Response
    {
        $assistantUser = $this->resolveAssistantUser($request, $assistant);
        abort_unless($assistantUser->assistant->body->speaks(), 422, 'This assistant answers with sounds and actions, and has no voice.');

        $validated = $request->validate([
            'text' => ['required', 'string'],
            'instructions' => ['sometimes', 'nullable', 'string'],
        ]);

        try {
            $speech = $synthesizeSpeech->handle($assistantUser, $validated['text'], $validated['instructions'] ?? null);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response($speech->audio, 200)->header('Content-Type', $speech->contentType);
    }
}

<?php

namespace App\Http\Controllers\Api\Chat;

use App\Contracts\SttProvider;
use App\DTOs\ChatTurnReply;
use App\DTOs\IncomingChatMessage;
use App\Enums\ReplyDelivery;
use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\SendDiscordMessageRequest;
use App\Models\Assistants\AssistantUser;
use App\Models\Discord\DiscordChannel;
use App\Models\Settings;
use App\Services\Chat\Channels\DiscordChat;
use App\Services\Chat\ChatMessageHandler;
use App\Traits\ResolvesAssistantUser;
use Illuminate\Http\JsonResponse;

/**
 * Answers the messages node-discord-api relays from Discord.
 */
class DiscordMessageController extends Controller
{
    use ResolvesAssistantUser;

    public function store(SendDiscordMessageRequest $request, int $assistant, SttProvider $stt, ChatMessageHandler $chatMessageHandler, DiscordChat $channel): JsonResponse
    {
        $validated = $request->validated();
        $assistantUser = $this->resolveAssistantUser($request, $assistant);

        if (! empty($validated['dm_username'])) {
            DiscordChannel::updateOrCreate(
                ['discord_channel_id' => $validated['channel_id']],
                ['discord_server_id' => null, 'name' => $validated['dm_username']],
            );
        }

        $content = $validated['content'] ?? '';
        $hasAudio = ! empty($validated['audio']);

        if ($hasAudio) {
            $audioBytes = base64_decode($validated['audio'], true);
            if ($audioBytes === false) {
                return response()->json(['message' => 'Invalid audio payload.'], 422);
            }

            try {
                $transcription = $stt->transcribe($audioBytes, 'audio.'.$this->audioExtension($validated['audioContentType']));
            } catch (\RuntimeException $e) {
                return response()->json(['message' => $e->getMessage()], 502);
            }

            if (trim($transcription) === '') {
                return response()->json(['content' => "Sorry, I couldn't make out what you said. Could you try again?"]);
            }

            $content = trim($content) !== '' ? trim($content).' '.$transcription : $transcription;
        }

        $conversation = $assistantUser->conversations()->firstOrCreate(
            ['discord_channel_id' => $validated['channel_id']],
            ['title' => 'New conversation'],
        );

        $voiceResponseMode = $this->voiceResponseMode($assistantUser);
        $answersInVoice = $hasAudio && in_array($voiceResponseMode, ['both', 'voiceOnly'], true);

        $reply = $chatMessageHandler->handle(new IncomingChatMessage(
            channel: $channel,
            assistantUser: $assistantUser,
            conversation: $conversation,
            content: $content,
            images: ! empty($validated['images'][0]) ? [$validated['images'][0]] : [],
            authorPrefix: empty($validated['dm_username']) && ! empty($validated['author_username']) && trim($content) !== '' ? "{$validated['author_username']}: " : '',
            discordMessageId: $validated['message_id'] ?? null,
            delivery: $answersInVoice ? ReplyDelivery::VoiceMessage : ReplyDelivery::Text,
        ));

        return response()->json($this->payload($reply, $answersInVoice && $voiceResponseMode === 'voiceOnly'));
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(ChatTurnReply $reply, bool $voiceOnly): array
    {
        if ($reply->imageUrl !== null) {
            return ['content' => $reply->content, 'image_url' => $reply->imageUrl];
        }

        if ($reply->video !== null) {
            return ['content' => $reply->content];
        }

        return [
            'content' => $voiceOnly && $reply->speech !== null ? null : $reply->content,
            'audioBase64' => $reply->speech !== null ? base64_encode($reply->speech->audio) : null,
            'audioContentType' => $reply->speech?->contentType,
            'audioError' => $reply->speechError,
        ];
    }

    /**
     * Whether a voice message gets a voice reply: 'both', 'voiceOnly' or 'textOnly'.
     */
    private function voiceResponseMode(AssistantUser $assistantUser): string
    {
        $settings = Settings::where('user_id', $assistantUser->user_id)
            ->where('assistant_id', $assistantUser->assistant_id)
            ->first();

        return $settings?->data['discordVoiceResponseMode'] ?? 'both';
    }

    private function audioExtension(string $mimeType): string
    {
        return match (trim(explode(';', $mimeType)[0])) {
            'audio/ogg' => 'ogg',
            'audio/mpeg', 'audio/mp3' => 'mp3',
            'audio/wav', 'audio/x-wav' => 'wav',
            'audio/webm' => 'webm',
            'audio/mp4' => 'mp4',
            default => 'wav',
        };
    }
}

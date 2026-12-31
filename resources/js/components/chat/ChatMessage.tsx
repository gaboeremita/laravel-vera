import { memo } from 'react';
import type { ReactNode } from 'react';
import ThinkingBlock from './ThinkingBlock.tsx';
import VoiceInstructionsBlock from './VoiceInstructionsBlock.tsx';
import ActivityLine from './ActivityLine.tsx';
import AgentToolCallsTrace from './AgentToolCallsTrace.tsx';
import VoiceMessagePlayer from './VoiceMessagePlayer.tsx';
import MessageVideo from './MessageVideo.tsx';
import CitedMarkdown from './CitedMarkdown.tsx';
import type { ChatMessage as Message } from '../../types/chat.ts';
import type { Chart } from '../../utils/charts.ts';
import { underlinedParts } from '../../utils/termHighlights.ts';
import { toolCallText } from '../../utils/tools.ts';
import { formatUsage } from '../../utils/usage.ts';

interface ChatMessageProps {
	msg: Message;
	assistantName?: string;
	charts?: Chart[];
}

function InlineText({ text }: { text: string }) {
    if (!text) return null;

    // Split on VERA-specific patterns: *actions* and (thoughts)
    const parts: ReactNode[] = [];
    const regex = /(\*[^*]+\*|\([^)]+\))/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(<span key={lastIndex}>{text.slice(lastIndex, match.index)}</span>);
        }

        const segment = match[0];

        if (segment.startsWith('*')) {
            parts.push(
                <span key={match.index} className="italic text-fg-2">
                    {segment.slice(1, -1)}
                </span>
            );
        } else {
            parts.push(
                <span key={match.index} className="italic text-accent-3">
                    {segment}
                </span>
            );
        }

        lastIndex = match.index + segment.length;
    }

    if (lastIndex < text.length) {
        parts.push(<span key={lastIndex}>{text.slice(lastIndex)}</span>);
    }

    return <>{parts}</>;
}

function ChatMessage({ msg, assistantName = 'ASSISTANT', charts }: ChatMessageProps) {
    const isAssistant = msg.role === 'assistant';

    return (
        <div className="mb-4 leading-normal">
            <span className={`font-bold text-[0.7rem] tracking-[0.1em] uppercase ${isAssistant ? 'text-danger' : 'text-fg-3'}`}>
                {isAssistant ? `${assistantName.toUpperCase()}>` : 'USER>'}
            </span>

            {isAssistant && msg.thinking && (
                <ThinkingBlock content={msg.thinking} label={msg.video ? 'Video Prompt' : msg.image ? 'Image Prompt' : 'Thinking Process'} isWriting={msg.isBeforeText} />
            )}
            {isAssistant && msg.systemPrompt && (
                <ThinkingBlock content={msg.systemPrompt} label={`Prompt sent · ${msg.systemPrompt.length.toLocaleString()} characters · ~${Math.round(msg.systemPrompt.length / 4).toLocaleString()} tokens`} plain />
            )}
            {isAssistant && msg.usage && msg.usage.length > 0 && (
                <ThinkingBlock content={formatUsage(msg.usage)} label="Usage" plain />
            )}
            {isAssistant && msg.ttsInstructions && <VoiceInstructionsBlock content={msg.ttsInstructions} />}
            {isAssistant && msg.toolCalls && <AgentToolCallsTrace toolCalls={msg.toolCalls} callerName={assistantName} />}
            {isAssistant && msg.audioBase64 && <VoiceMessagePlayer audioBase64={msg.audioBase64} audioContentType={msg.audioContentType} />}

            {msg.image && (
                <img
                    src={msg.image}
                    alt={isAssistant ? 'Generated image' : 'User attachment'}
                    className="mt-1 mb-2 max-h-48 rounded border border-line-1"
                />
            )}

            {msg.video && <MessageVideo video={msg.video} />}

            <div className={`mt-0.5 text-sm ${isAssistant ? 'text-fg-1' : 'text-fg-2'}`}>
                {isAssistant ? (
                    <CitedMarkdown charts={charts}>{msg.content}</CitedMarkdown>
                ) : (
                    <p className="whitespace-pre-wrap">
                        {msg.underlines ? (
                            underlinedParts(msg.content, msg.underlines).map((part, index) => (
                                part.underlined
                                    ? <u key={index} className="decoration-danger underline-offset-2">{part.text}</u>
                                    : <InlineText key={index} text={part.text} />
                            ))
                        ) : (
                            <InlineText text={msg.content} />
                        )}
                    </p>
                )}
                {isAssistant && msg.missingTerms && (
                    <p className="text-danger text-[0.7rem] mt-1">
                        Missing: {msg.missingTerms.map((term) => term.target).join(', ')}
                    </p>
                )}
                {msg.loading && (
                    <ActivityLine startedAt={msg.startedAt}>
                        {msg.generatingImage ? 'Generating image…' : msg.latestToolCall ? toolCallText(msg.latestToolCall, assistantName) : `${assistantName} is thinking…`}
                    </ActivityLine>
                )}
            </div>
        </div>
    );
}

export default memo(ChatMessage);

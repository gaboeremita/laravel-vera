import { memo } from 'react';
import ThinkingBlock from "./ThinkingBlock";
import VoiceInstructionsBlock from "./VoiceInstructionsBlock";
import AgentToolCallsTrace from "./AgentToolCallsTrace";
import VoiceMessagePlayer from "./VoiceMessagePlayer";
import MessageVideo from "./MessageVideo";
import CitedMarkdown from './CitedMarkdown.jsx';
import veraAvatar from '../../../images/vera-avatar.png';
import { underlinedParts } from '../../utils/termHighlights.js';
import { formatUsage } from '../../utils/usage.js';

function InlineText({ text }) {
    if (!text) return null;

    // Split on VERA-specific patterns: *actions* and (thoughts)
    const parts = [];
    const regex = /(\*[^*]+\*|\([^)]+\))/g;
    let lastIndex = 0;
    let match;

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

function ChatMessage({ msg, assistantName = 'ASSISTANT', charts }) {
    const isAssistant = msg.role === 'assistant';

    return (
        <div className="mb-4 leading-normal">
            <span className={`font-bold text-[0.7rem] tracking-[0.1em] uppercase ${isAssistant ? 'text-danger' : 'text-fg-3'}`}>
                {isAssistant ? `${assistantName.toUpperCase()}>` : 'USER>'}
            </span>

            {isAssistant && msg.thinking && (
                <ThinkingBlock content={msg.thinking} label={msg.video ? 'Video Prompt' : msg.image ? 'Image Prompt' : 'Thinking Process'} isWriting={msg.loading} />
            )}
            {isAssistant && msg.systemPrompt && (
                <ThinkingBlock content={msg.systemPrompt} label={`Prompt sent · ${msg.systemPrompt.length.toLocaleString()} characters · ~${Math.round(msg.systemPrompt.length / 4).toLocaleString()} tokens`} plain />
            )}
            {isAssistant && msg.usage?.length > 0 && (
                <ThinkingBlock content={formatUsage(msg.usage)} label="Usage" plain />
            )}
            {isAssistant && msg.ttsInstructions && <VoiceInstructionsBlock content={msg.ttsInstructions} />}
            {isAssistant && msg.toolCalls && <AgentToolCallsTrace toolCalls={msg.toolCalls} />}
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
                    <span className="inline-flex items-center gap-2 align-middle">
                        <span className="thinking w-4 h-4 inline-block">
                            <img src={veraAvatar} alt="" aria-hidden="true" className="w-full h-full object-contain" />
                            <img src={veraAvatar} alt="" aria-hidden="true" className="depth absolute inset-0 w-full h-full object-contain" />
                        </span>
                        <span className="thinking-label">
                            {msg.generatingImage ? 'Generating image…' : `${assistantName} is thinking…`}
                        </span>
                    </span>
                )}
            </div>
        </div>
    );
}

export default memo(ChatMessage);

interface TaggedText {
    tags: Record<string, string[]>;
    text: string;
}

interface EmotionReading {
    emotion: string;
    intimate: boolean;
    text: string;
}

interface PoseReading {
    pose: string | null;
    text: string;
}

const KEPT_IN_TEXT = ['ooc', 'chart'];

function unquoteTagValue(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 2) return trimmed;

    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === "'" && last === "'") || (first === '"' && last === '"')) {
        return trimmed.slice(1, -1).trim();
    }

    return trimmed;
}

function cleanTaggedText(text: string) {
    return text
        .replace(/[ \t]+$/gm, '')
        .replace(/^[ \t]+/gm, '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+([,.;!?])/g, '$1')
        .replace(/(?:\r?\n){3,}/g, '\n\n')
        .trim();
}

/**
 * Extracts every identified metadata tag regardless of position. OOC is a
 * conversation protocol and a chart tag marks where the reply places a chart,
 * so both remain in the text.
 */
export function extractResponseTags(text: string): TaggedText {
    const tags: Record<string, string[]> = {};
    const remaining = text.replace(/\[([a-z][a-z0-9 _-]*):\s*([^\]\r\n]*)\]/giu, (match, rawIdentifier: string, rawValue: string) => {
        const identifier = rawIdentifier.trim().replace(/\s+/g, ' ').toLowerCase();
        if (KEPT_IN_TEXT.includes(identifier)) return match;

        (tags[identifier] ||= []).push(unquoteTagValue(rawValue));
        return '';
    });

    return { tags, text: cleanTaggedText(remaining) };
}

/**
 * Parses identified emotion metadata and legacy bare emotion tags from saved
 * messages. New model output uses [emotion: name].
 */
export function parseEmotionFromResponse(text: string, validEmotions: string[] = []): EmotionReading {
    const extracted = extractResponseTags(text);
    let remaining = extracted.text;
    let emotion: string | null = null;
    let intimate = (extracted.tags.intimate || []).some((value) => ['1', 'true', 'yes', 'on', 'intimate'].includes(value.toLowerCase()));

    const identifiedEmotion = extracted.tags.emotion?.[0];
    if (identifiedEmotion) {
        const canonical = validEmotions.find((candidate) => candidate.toLowerCase() === identifiedEmotion.toLowerCase());
        if (canonical !== undefined || validEmotions.length === 0) emotion = canonical ?? identifiedEmotion;
    }

    remaining = remaining.replace(/\[([^\]\r\n]+)\]/gu, (match, rawValue: string) => {
        const value = rawValue.trim();
        if (/^ooc(?:\s*:)?$/i.test(value)) return match;

        if (value.toLowerCase() === 'intimate') {
            intimate = true;
            return '';
        }

        const canonical = validEmotions.find((candidate) => candidate.toLowerCase() === value.toLowerCase());
        if (canonical !== undefined || (validEmotions.length === 0 && /^[a-zA-Z]+$/.test(value))) {
            emotion ??= canonical ?? value.toLowerCase();
            return '';
        }

        return match;
    });

    emotion ??= intimate ? 'seduced' : 'default';

    return { emotion, intimate, text: cleanTaggedText(remaining) };
}

/**
 * Parses identified pose metadata and legacy bare pose tags from saved
 * messages. New model output uses [pose: exact name].
 */
export function parsePoseFromResponse(text: string, validPoseNames: string[] = []): PoseReading {
    const extracted = extractResponseTags(text);
    let remaining = extracted.text;
    let pose: string | null = null;

    const identifiedPose = extracted.tags.pose?.[0];
    if (identifiedPose) {
        pose = validPoseNames.find((candidate) => candidate.toLowerCase() === identifiedPose.toLowerCase()) ?? null;
    }

    remaining = remaining.replace(/\[([^\]\r\n]+)\]/gu, (match, rawValue: string) => {
        const value = rawValue.trim();
        if (/^ooc(?:\s*:)?$/i.test(value)) return match;

        const canonical = validPoseNames.find((candidate) => candidate.toLowerCase() === value.toLowerCase());
        if (canonical !== undefined) {
            pose ??= canonical;
            return '';
        }

        return match;
    });

    return { pose, text: cleanTaggedText(remaining) };
}

/**
 * Strips asterisk-wrapped stage directions / action narration, and the places
 * of charts, from text before it's sent to TTS. Defense-in-depth alongside the voice-mode prompt
 * instructions — models don't always follow formatting instructions.
 */
export function stripForSpeech(text: string): string {
    return text
        .replace(/\[chart:[a-z0-9]+\]/g, '')
        .replace(/\*[^*]+\*/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{2,}/g, '\n')
        .trim();
}

/**
 * What the user actually said in a voice transcript, with the sound
 * descriptions speech-to-text adds for noise removed: "(water splashing)",
 * "[Music]", "*coughs*", "♪". Empty when the transcript is only sounds.
 */
export function spokenWords(transcript: string | null | undefined): string {
    const words = (transcript ?? '')
        .replace(/\([^)]*\)|\[[^\]]*\]|\*[^*]*\*|[♪♫]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim();

    return /[\p{L}\p{N}]/u.test(words) ? words : '';
}

/** A text with more words after it, kept apart by a space. */
export function addWords(text: string, words: string): string {
    return text === '' || /\s$/u.test(text) ? text + words : `${text} ${words}`;
}

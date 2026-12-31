import { createContext } from 'react';
import type { ConversationOfAssistant } from '../types/chat.ts';

/** The conversation whose sources the texts below cite, or null where sources can't be opened. */
export const SourcesContext = createContext<ConversationOfAssistant | null>(null);

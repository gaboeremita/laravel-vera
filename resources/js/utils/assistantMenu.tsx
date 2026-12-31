import { Archive, AudioLines, Image, MessageCircle, MessagesSquare, Plug, ScrollText, Server, Settings, Video } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface AssistantMenuItem {
	label: string;
	to: string;
	icon: LucideIcon;
}

export function getAssistantMenuItems(assistantId: number | string): AssistantMenuItem[] {
	return [
		{ label: 'Conversations', to: `/assistants/${assistantId}/conversations`, icon: MessagesSquare },
		{ label: 'Prompt', to: `/assistants/${assistantId}/prompt`, icon: ScrollText },
		{ label: 'Providers', to: `/assistants/${assistantId}/providers`, icon: Server },
		{ label: 'Image Gen', to: `/assistants/${assistantId}/image-gen-providers`, icon: Image },
		{ label: 'Video Gen', to: `/assistants/${assistantId}/video-gen-providers`, icon: Video },
		{ label: 'Voice', to: `/assistants/${assistantId}/voice`, icon: AudioLines },
		{ label: 'MCP Servers', to: `/assistants/${assistantId}/mcp-servers`, icon: Plug },
		{ label: 'Discord', to: `/assistants/${assistantId}/discord`, icon: MessageCircle },
		{ label: 'Archive', to: `/assistants/${assistantId}/archive`, icon: Archive },
		{ label: 'Settings', to: `/assistants/${assistantId}/settings`, icon: Settings },
	];
}

import type { ReactNode } from 'react';
import { ArrowUp, LoaderCircle } from 'lucide-react';
import IconButton from '../common/IconButton.tsx';
import FieldBox from '../common/fields/FieldBox.tsx';
import { AttachedImage, AttachImageButton } from './ImageAttachment.tsx';
import MessageInput from './MessageInput.tsx';
import type { MessageInputProps } from './MessageInput.tsx';
import { DictationButton } from './SpeechButtons.tsx';

interface MessageBarProps extends MessageInputProps {
	prompt?: ReactNode;
	image: string | null;
	onImage: (image: string | null) => void;
	canAttach?: boolean;
	dictationShortcut?: string | null;
	actions?: ReactNode;
	canSend: boolean;
	isSending: boolean;
}

/**
 * Where the user writes, dictates and sends a message, and the picture that goes
 * with it. `prompt` is a text before the field, `actions` are more buttons inside
 * it, and the other props go to the MessageInput.
 */
export default function MessageBar({ prompt = null, image, onImage, canAttach = true, dictation, dictationShortcut = null, actions = null, canSend, isSending, onSend, className = '', ...input }: MessageBarProps) {
	return (
		<>
			{image && <AttachedImage image={image} onRemove={() => onImage(null)} className={className} />}
			<div className={`flex shrink-0 items-end gap-3 border-t border-line-1 py-3 ${className}`}>
				{prompt && <span className="flex h-9.5 shrink-0 items-center text-fg-3 text-xs">{prompt}</span>}
				<div className="min-w-0 flex-1">
					<FieldBox
						before={<AttachImageButton onAttach={onImage} disabled={!canAttach} />}
						after={<><DictationButton dictation={dictation} shortcut={dictationShortcut} />{actions}</>}
					>
						<MessageInput onSend={onSend} dictation={dictation} {...input} />
					</FieldBox>
				</div>
				<div className="flex h-9.5 shrink-0 items-center">
					<IconButton label="Send" color="primary" onClick={onSend} disabled={!canSend}>
						{isSending ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowUp size={16} />}
					</IconButton>
				</div>
			</div>
		</>
	);
}

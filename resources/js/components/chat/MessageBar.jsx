import { ArrowUp, LoaderCircle } from 'lucide-react';
import IconButton from '../common/IconButton.jsx';
import FieldBox from '../common/fields/FieldBox.jsx';
import { AttachedImage, AttachImageButton } from './ImageAttachment.jsx';
import MessageInput from './MessageInput.jsx';
import { DictationButton } from './SpeechButtons.jsx';

/**
 * Where the user writes, dictates and sends a message, and the picture that goes
 * with it. `prompt` is a text before the field, `actions` are more buttons inside
 * it, and the other props go to the MessageInput.
 */
export default function MessageBar({ prompt = null, image, onImage, canAttach = true, dictation, dictationShortcut = null, actions = null, canSend, isSending, onSend, className = '', ...input }) {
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

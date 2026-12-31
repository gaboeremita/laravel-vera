import type { ChatVideo } from '../../types/chat.ts';
import ActivityLine from './ActivityLine.tsx';

export default function MessageVideo({ video }: { video: ChatVideo }) {
    if (video.status === 'completed' && video.url) {
        return (
            <video
                src={video.url}
                controls
                playsInline
                preload="metadata"
                className="mt-1 mb-2 max-h-48 rounded border border-line-1"
            />
        );
    }

    if (video.status === 'failed') {
        return (
            <p className="text-danger text-[0.7rem] mt-1">
                Video failed: {video.failure_reason || 'unknown error'}
            </p>
        );
    }

    return (
        <div className="mt-1 mb-2">
            <ActivityLine>{video.status === 'generating' ? 'Generating video…' : 'Queued…'}</ActivityLine>
        </div>
    );
}

import { useState } from "react";
import type { ReactNode } from "react";
import { formatMessage } from "../../utils/formatMessage.tsx";

interface ThinkingBlockProps {
	content?: string | null;
	label?: string;
	plain?: boolean;
	isWriting?: boolean;
	children?: ReactNode;
}

/** Opens its text, or its `children` when they bring their own look. `isWriting` keeps it open while its text is being written, unless the user closes it. */
export default function ThinkingBlock({ content, label = "Thinking Process", plain = false, isWriting = false, children }: ThinkingBlockProps) {
    const [chosen, setChosen] = useState<boolean | null>(null);
    const isOpen = chosen ?? isWriting;

    if (!content && !children) return null;

    return (
        <div className="my-3">
            <button
                onClick={() => setChosen(!isOpen)}
                className="flex items-center gap-1.5 text-[0.7rem] tracking-[0.1em] uppercase text-fg-3 hover:text-fg-2 transition-colors cursor-pointer"
            >
        <span className={`inline-block transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}>
          ▶
        </span>
                {label}
            </button>
            {isOpen && children && <div className="mt-2 ml-6">{children}</div>}
            {isOpen && !children && (
                <div className="mt-2 pl-4 border-l border-line-1 text-[0.75rem] leading-relaxed text-fg-3 whitespace-pre-wrap">
                    {plain ? content : formatMessage(content ?? '')}
                </div>
            )}
        </div>
    );
}
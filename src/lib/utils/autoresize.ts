import type { Attachment } from 'svelte/attachments';

export function autoresize(value: () => string, maxHeight = 560): Attachment<HTMLTextAreaElement> {
	return (node) => {
		value();

		node.style.height = 'auto';
		const contentHeight = node.scrollHeight;

		node.style.height = `${Math.min(contentHeight, maxHeight)}px`;
		node.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
	};
}

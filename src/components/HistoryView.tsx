import { useState } from 'react';
import { ArrowLeft, MessageSquareText, Trash2 } from 'lucide-react';
import type { ChatSessionArchive } from '../types/health';
import { useConfirm } from './ConfirmSheet';

interface HistoryViewProps {
  chatArchives: ChatSessionArchive[];
  onDeleteArchive: (archiveId: string) => void;
}

export function HistoryView({ chatArchives, onDeleteArchive }: HistoryViewProps) {
  const [selectedArchive, setSelectedArchive] = useState<ChatSessionArchive | null>(null);
  const [confirm, confirmSheet] = useConfirm();

  if (selectedArchive) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6">
        <button
          type="button"
          onClick={() => setSelectedArchive(null)}
          className="inline-flex min-h-[52px] items-center gap-2 self-start rounded-xl border border-outline-variant bg-surface px-5 text-base font-semibold text-on-surface hover:bg-surface-container"
        >
          <ArrowLeft className="size-5" aria-hidden="true" /> All past chats
        </button>
        <div className="rounded-2xl border border-outline-variant bg-surface p-5">
          <h2 className="font-headline text-2xl font-bold text-on-surface">{selectedArchive.title}</h2>
          <p className="mt-1 text-base text-on-surface-variant">Saved {selectedArchive.archivedAtCat} · {selectedArchive.messageCount} messages</p>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl bg-chat-wallpaper p-3">
          {selectedArchive.messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[90%] break-words rounded-2xl px-4 py-3 text-lg leading-relaxed ${
                    isUser ? 'rounded-tr-none bg-bubble-out text-on-bubble-out' : 'rounded-tl-none bg-bubble-in text-on-bubble-in shadow-xs'
                  }`}
                >
                  <p>{msg.text}</p>
                  <span className={`mt-1 block text-[13px] text-right text-bubble-meta`}>{msg.timestampCat}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6">
      {confirmSheet}
      <p className="text-base text-on-surface-variant">
        Each time you start a new chat, the old one is kept here. Your readings are always kept in Health trends.
      </p>
      {chatArchives.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant bg-surface p-6 text-center text-lg text-on-surface-variant">
          No past chats yet.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {chatArchives.map((archive) => (
            <li key={archive.id} className="flex items-center gap-2 rounded-2xl border border-outline-variant bg-surface p-2 pl-4">
              <button type="button" onClick={() => setSelectedArchive(archive)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 text-left">
                <MessageSquareText className="size-6 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate text-lg font-bold text-on-surface">{archive.title}</span>
                  <span className="block text-base text-on-surface-variant">{archive.archivedAtCat}</span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete chat “${archive.title}”`}
                onClick={async () => {
                  const ok = await confirm({
                    icon: <Trash2 size={28} aria-hidden="true" />,
                    title: 'Delete this past chat?',
                    message: 'Only the conversation is removed. Your readings are not affected.',
                    confirmLabel: 'Delete chat',
                    cancelLabel: 'Keep it',
                    tone: 'danger',
                  });
                  if (ok) onDeleteArchive(archive.id);
                }}
                className="grid size-[56px] shrink-0 place-items-center rounded-xl text-error hover:bg-error-container/40"
              >
                <Trash2 className="size-5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import React, { useRef, useState } from 'react';
import {
  FileText,
  Folder,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { SidebarConfig, UserProject, WorkspaceFile } from '@shared/types';
import {
  compareNoteSiblings,
  compareNoteSiblingsByLastEdited,
  noteDisplayTitle,
} from '@shared/notePages';
import { AnchoredEmojiPicker } from './EmojiPicker';
import { isPdfName, PdfPageIcon } from './PdfPageIcon';
import {
  FILES_FOLDER,
  isDraftFileId,
  libraryFileMatchesProject,
  relativePathOf,
  sidebarChatLabel,
  sidebarModuleOptionsOf,
} from '@shared/types';
import { compareSidebarItems, manualRank } from './sidebar/sidebarState';

export const ProjectHome: React.FC<{
  projectFolder: string;
  project: UserProject;
  files: WorkspaceFile[];
  sidebarConfig?: SidebarConfig;
  onOpenFile: (fileId: string) => void;
  onCreateNote: () => void;
  onCreateChat: () => void;
  onImportFile: () => void;
  onImportFolder: () => void;
  onRename: (name: string) => void;
  onUpdateDescription: (description: string) => void;
  onUpdateEmoji: (emoji: string) => void;
  onDelete: () => void;
}> = ({
  projectFolder,
  project,
  files,
  sidebarConfig,
  onOpenFile,
  onCreateNote,
  onCreateChat,
  onImportFile,
  onImportFolder,
  onRename,
  onUpdateDescription,
  onUpdateEmoji,
  onDelete,
}) => {
  const notesSort = sidebarModuleOptionsOf(sidebarConfig, 'notes').sort;
  const chatSort = sidebarModuleOptionsOf(sidebarConfig, 'chat').sort;
  const filesSort = sidebarModuleOptionsOf(sidebarConfig, 'files').sort;
  const chatRank = manualRank(sidebarConfig?.manualOrder?.chat);
  const fileRank = manualRank(sidebarConfig?.manualOrder?.files);

  const notes = files
    .filter(
      (file) =>
        file.type === 'note' &&
        file.project === projectFolder &&
        !file.name.startsWith('.')
    )
    .sort(notesSort === 'lastEdited' ? compareNoteSiblingsByLastEdited : compareNoteSiblings);
  const chats = files
    .filter(
      (file) =>
        file.type === 'chat' && file.project === projectFolder && !isDraftFileId(file.id)
    )
    .sort((a, b) =>
      compareSidebarItems(a, b, chatSort, chatRank, relativePathOf, sidebarChatLabel)
    );
  const projectFiles = files
    .filter((file) => {
      if (file.type !== 'file' && file.type !== 'folder') return false;
      if (!file.name || file.name.startsWith('.')) return false;
      const rel = relativePathOf(file);
      if (!rel.startsWith(`${FILES_FOLDER}/`)) return false;
      return libraryFileMatchesProject(file, projectFolder, files);
    })
    .sort((a, b) =>
      compareSidebarItems(a, b, filesSort, fileRank, relativePathOf, (file) => file.name)
    );

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState(project.description ?? '');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const descriptionDone = useRef(false);
  const emojiAnchorRef = useRef<HTMLButtonElement>(null);

  const commitName = () => {
    const next = nameDraft.trim();
    if (next && next !== project.name) onRename(next);
    setEditingName(false);
  };

  const beginDescriptionEdit = () => {
    descriptionDone.current = false;
    setDescriptionDraft(project.description ?? '');
    setEditingDescription(true);
  };

  const finishDescription = (save: boolean) => {
    if (descriptionDone.current) return;
    descriptionDone.current = true;
    if (save) {
      const next = descriptionDraft.trim();
      if (next !== (project.description ?? '').trim()) onUpdateDescription(next);
    }
    setEditingDescription(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-transparent">
      <div className="mx-auto w-full max-w-2xl px-8 py-10">
        <header className="mb-8">
          <button
            ref={emojiAnchorRef}
            type="button"
            aria-label="Change emoji"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
            className="liquid-glass-control mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-[32px] transition hover:bg-white/90"
            title="Change emoji"
          >
            {project.emoji || <Folder className="w-7 h-7 text-indigo-500" />}
          </button>
          {emojiOpen && (
            <AnchoredEmojiPicker
              anchor={emojiAnchorRef.current}
              current={project.emoji || undefined}
              onClose={() => setEmojiOpen(false)}
              onSelect={(emoji, keepOpen) => {
                onUpdateEmoji(emoji);
                if (!keepOpen) setEmojiOpen(false);
              }}
              onRemove={
                project.emoji
                  ? () => {
                      onUpdateEmoji('');
                      setEmojiOpen(false);
                    }
                  : undefined
              }
            />
          )}
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitName();
                if (event.key === 'Escape') setEditingName(false);
              }}
              className="w-full border-b border-white/60 pb-1 text-3xl font-semibold text-zinc-900 focus:border-indigo-400 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(project.name);
                setEditingName(true);
              }}
              className="group flex items-center gap-2 text-left"
            >
              <h1 className="text-3xl font-semibold text-zinc-900">{project.name}</h1>
              <Pencil className="w-4 h-4 text-zinc-300 opacity-0 group-hover:opacity-100 transition" />
            </button>
          )}
          {editingDescription ? (
            <input
              autoFocus
              aria-label="Project description"
              value={descriptionDraft}
              onChange={(event) => setDescriptionDraft(event.target.value)}
              onBlur={() => finishDescription(true)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  finishDescription(true);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  finishDescription(false);
                }
              }}
              placeholder="Add a short description…"
              className="mt-2 w-full border-b border-white/60 bg-transparent pb-0.5 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-indigo-400 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={beginDescriptionEdit}
              className={`mt-2 block w-full text-left text-sm hover:text-zinc-700 ${
                project.description?.trim() ? 'text-zinc-600' : 'text-zinc-400'
              }`}
            >
              {project.description?.trim() || 'Add a short description…'}
            </button>
          )}
        </header>

        <Section
          title="Notes"
          action={
            <GhostButton onClick={onCreateNote} icon={<Plus className="w-3.5 h-3.5" />}>
              New note
            </GhostButton>
          }
        >
          {notes.length === 0 ? (
            <EmptyRow>No notes in this project yet.</EmptyRow>
          ) : (
            notes.map((file) => (
              <RowButton
                key={file.id}
                icon={
                  file.icon ? (
                    <span className="text-base">{file.icon}</span>
                  ) : (
                    <FileText className="w-4 h-4 text-zinc-400" />
                  )
                }
                label={noteDisplayTitle(file)}
                onClick={() => onOpenFile(file.id)}
              />
            ))
          )}
        </Section>

        <Section
          title="Chats"
          action={
            <GhostButton onClick={onCreateChat} icon={<Plus className="w-3.5 h-3.5" />}>
              New chat
            </GhostButton>
          }
        >
          {chats.length === 0 ? (
            <EmptyRow>No chats in this project yet.</EmptyRow>
          ) : (
            chats.map((file) => (
              <RowButton
                key={file.id}
                icon={<MessageSquare className="w-4 h-4 text-indigo-600" />}
                label={sidebarChatLabel(file)}
                onClick={() => onOpenFile(file.id)}
              />
            ))
          )}
        </Section>

        <Section
          title="Files"
          action={
            <div className="flex gap-1">
              <GhostButton onClick={onImportFile} icon={<Plus className="w-3.5 h-3.5" />}>
                Add file
              </GhostButton>
              <GhostButton onClick={onImportFolder} icon={<Plus className="w-3.5 h-3.5" />}>
                Add folder
              </GhostButton>
            </div>
          }
        >
          {projectFiles.length === 0 ? (
            <EmptyRow>No files in this project yet.</EmptyRow>
          ) : (
            projectFiles.map((file) => (
              <RowButton
                key={file.id}
                icon={
                  file.type === 'folder' ? (
                    <Folder className="w-4 h-4 text-indigo-500" />
                  ) : isPdfName(file.name, file.extension) ? (
                    <PdfPageIcon className="h-4 w-4 text-rose-600" />
                  ) : (
                    <FileText className="w-4 h-4 text-zinc-400" />
                  )
                }
                label={file.name}
                onClick={() => {
                  if (file.type !== 'folder') onOpenFile(file.id);
                }}
              />
            ))
          )}
        </Section>

        <button
          type="button"
          onClick={onDelete}
          className="mt-10 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-rose-600 hover:bg-white/60"
        >
          <Trash2 className="w-4 h-4" />
          Delete project
        </button>
      </div>
    </div>
  );
};

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{title}</h2>
        {action}
      </div>
      <div className="rounded-xl border border-white/60 divide-y divide-white/50">{children}</div>
    </section>
  );
}

function RowButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-zinc-700 hover:bg-white/60"
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

function GhostButton({
  children,
  onClick,
  icon,
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-white/60"
    >
      {icon}
      {children}
    </button>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-3 text-sm italic text-zinc-400">{children}</p>;
}

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import StarterKit from "@tiptap/starter-kit";
import type { ReactNode } from "react";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  BoldIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  RedoIcon,
  StrikeIcon,
  UnderlineIcon,
  UndoIcon,
} from "../ui/Icons";

function ToolButton({ active, onClick, label, children }: { active?: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // mousedown + preventDefault keeps the editor selection while clicking toolbar buttons
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className={`rounded p-1.5 ${active ? "bg-brand-50 text-brand" : "text-neutral-500 hover:bg-neutral-200"}`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-lg bg-white px-2 py-1 shadow-sm">
      <ToolButton label="Undo" onClick={() => chain().undo().run()}><UndoIcon size={16} /></ToolButton>
      <ToolButton label="Redo" onClick={() => chain().redo().run()}><RedoIcon size={16} /></ToolButton>
      <span className="mx-1 h-4 w-px bg-neutral-200" />
      <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => chain().toggleBold().run()}><BoldIcon size={16} /></ToolButton>
      <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => chain().toggleItalic().run()}><ItalicIcon size={16} /></ToolButton>
      <ToolButton label="Underline" active={editor.isActive("underline")} onClick={() => chain().toggleUnderline().run()}><UnderlineIcon size={16} /></ToolButton>
      <ToolButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => chain().toggleStrike().run()}><StrikeIcon size={16} /></ToolButton>
      <span className="mx-1 h-4 w-px bg-neutral-200" />
      <ToolButton label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => chain().setTextAlign("left").run()}><AlignLeftIcon size={16} /></ToolButton>
      <ToolButton label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => chain().setTextAlign("center").run()}><AlignCenterIcon size={16} /></ToolButton>
      <span className="mx-1 h-4 w-px bg-neutral-200" />
      <ToolButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => chain().toggleBulletList().run()}><ListIcon size={16} /></ToolButton>
      <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => chain().toggleOrderedList().run()}><ListOrderedIcon size={16} /></ToolButton>
      <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => chain().toggleBlockquote().run()}><QuoteIcon size={16} /></ToolButton>
    </div>
  );
}

export function RichTextEditor({ onChange }: { onChange: (html: string, isEmpty: boolean) => void }) {
  const editor = useEditor({
    extensions: [StarterKit, Underline, TextAlign.configure({ types: ["paragraph"] })],
    editorProps: {
      attributes: { class: "editor-content min-h-[280px] px-4 py-3 text-sm outline-none", "aria-label": "Email body" },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML(), editor.isEmpty),
  });

  if (!editor) return null;

  return (
    <div className="rounded-xl bg-neutral-50 p-3">
      <p className="mb-2 px-1 text-sm text-neutral-400">Type Your Reply...</p>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

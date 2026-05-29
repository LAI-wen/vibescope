import { useState, useEffect, useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import Icons from "../ui/Icons";
import type { Session, MyTask } from "../../types/index";

export function MyTake({
  session,
  onUpdate,
}: {
  session: Session;
  onUpdate: (updated: Session) => void;
}) {
  const [note, setNote] = useState(session.myNote ?? "");
  const [newItem, setNewItem] = useState("");
  const [open, setOpen] = useState(!!(session.myNote || (session.myTasks?.length ?? 0) > 0));
  const [aiExpanded, setAiExpanded] = useState(false);
  const [noteEditing, setNoteEditing] = useState(false);

  useEffect(() => {
    setNote(session.myNote ?? "");
    setOpen(!!(session.myNote || (session.myTasks?.length ?? 0) > 0));
    setAiExpanded(false);
    setNewItem("");
    setNoteEditing(false);
  }, [session.id]);

  const noteHtml = useMemo(
    () => note.trim() ? DOMPurify.sanitize(marked.parse(note, { async: false }) as string) : "",
    [note]
  );

  function saveNote() {
    const trimmed = note.trim() || undefined;
    if (trimmed === session.myNote) return;
    onUpdate({ ...session, myNote: trimmed });
  }

  function addFromAI(step: { id: string; text: string }) {
    const already = (session.myTasks ?? []).some((t) => t.text === step.text);
    if (already) return;
    const task: MyTask = { id: crypto.randomUUID(), text: step.text, done: false, fromAI: true };
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), task] });
  }

  function addOwn(raw: string) {
    const items = raw.split(";").map(s => s.trim()).filter(Boolean);
    const newTasks: MyTask[] = items.map(text => ({ id: crypto.randomUUID(), text, done: false, fromAI: false }));
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), ...newTasks] });
  }

  function toggleTask(id: string) {
    onUpdate({
      ...session,
      myTasks: (session.myTasks ?? []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    });
  }

  function deleteTask(id: string) {
    onUpdate({ ...session, myTasks: (session.myTasks ?? []).filter((t) => t.id !== id) });
  }

  if (!open) {
    return (
      <div
        className="card span-2 my-take-invite"
        onClick={() => setOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      >
        <Icons.Edit size={13} stroke="var(--text-mute)" />
        <span className="my-take-invite-text">What do you actually think about this?</span>
        <span className="my-take-invite-sub">Your decisions, not the AI's suggestions</span>
      </div>
    );
  }

  const aiAddedTexts = new Set((session.myTasks ?? []).filter((t) => t.fromAI).map((t) => t.text));

  return (
    <div className="card span-2 my-take">
      <div className="card-h">
        <Icons.Edit size={13} />
        <span className="title">My Take</span>
        <span className="sub">your decisions</span>
      </div>
      <div className="card-body my-take-body">
        {noteEditing || !note.trim() ? (
          <textarea
            className="my-take-note"
            placeholder="What I'm thinking… (supports Markdown)"
            value={note}
            autoFocus={noteEditing}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { saveNote(); setNoteEditing(false); }}
          />
        ) : (
          <div
            className="my-take-note-preview"
            onDoubleClick={() => setNoteEditing(true)}
            title="Double-click to edit"
            dangerouslySetInnerHTML={{ __html: noteHtml }}
          />
        )}

        {(session.myTasks ?? []).length > 0 && (
          <div className="my-take-section">
            <div className="my-take-section-h">My action items</div>
            {(session.myTasks ?? []).map((t) => (
              <div key={t.id} className="my-take-task-row">
                <input type="checkbox" checked={t.done} onChange={() => toggleTask(t.id)} />
                <span className="my-take-task-text" data-done={String(t.done)}>{t.text}</span>
                <button className="my-take-task-del" onClick={() => deleteTask(t.id)} title="Remove">×</button>
              </div>
            ))}
          </div>
        )}

        <input
          className="my-take-add"
          placeholder="+ Add my own item…"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newItem.trim()) {
              addOwn(newItem.trim());
              setNewItem("");
            }
            if (e.key === "Escape") setNewItem("");
          }}
        />

        {(session.nextSteps?.length ?? 0) > 0 && (
          <div className="my-take-section">
            <div className="my-take-ai-toggle-row">
              <button
                className="my-take-ai-toggle"
                onClick={() => setAiExpanded((v) => !v)}
              >
                <Icons.Chevron
                  size={10}
                  style={{ transform: aiExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 150ms" }}
                />
                <span>AI suggestions ({session.nextSteps?.length ?? 0})</span>
                {aiAddedTexts.size > 0 && (
                  <span className="my-take-ai-badge">{aiAddedTexts.size} added</span>
                )}
              </button>
              {aiAddedTexts.size < (session.nextSteps?.length ?? 0) && (
                <button className="btn" style={{ fontSize: 11 }}
                  onClick={() => session.nextSteps?.forEach(s => addFromAI(s))}>
                  Add all
                </button>
              )}
            </div>
            {aiExpanded && (session.nextSteps ?? []).map((step) => (
              <div key={step.id} className="my-take-ai-row">
                <span className="my-take-ai-text">{step.text}</span>
                {aiAddedTexts.has(step.text) ? (
                  <span className="my-take-ai-added">✓ Added</span>
                ) : (
                  <button className="btn" onClick={() => addFromAI(step)}>+ Add</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Calendar, CheckCircle2, Clock, FileText, History, Plus, Target } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCds } from "@/lib/cds/cds-context";
import type {
  CdsSubtopic,
  CdsTopic,
  TopicDifficulty,
  TopicPriority,
  TopicStatus,
} from "@/lib/cds/types";
import { ALL_TOPIC_STATUSES, StatusTag } from "./StatusBadge";
import { Tag } from "@/components/common/ui";

const field =
  "h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function TopicDetailDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: { kind: "topic"; data: CdsTopic } | { kind: "subtopic"; data: CdsSubtopic } | null;
}) {
  const { state, updateTopicOrSubtopic, addSubtopic } = useCds();

  const [status, setStatus] = useState<TopicStatus>("Not Started");
  const [priority, setPriority] = useState<TopicPriority>("Medium");
  const [difficulty, setDifficulty] = useState<TopicDifficulty>("Medium");
  const [estimatedMinutes, setEstimatedMinutes] = useState(90);
  const [actualMinutes, setActualMinutes] = useState(0);
  const [questionsPracticed, setQuestionsPracticed] = useState(0);
  const [accuracyPct, setAccuracyPct] = useState<string>("");
  const [dateStarted, setDateStarted] = useState<string>("");
  const [dateCompleted, setDateCompleted] = useState<string>("");
  const [targetWeek, setTargetWeek] = useState<number>(1);
  const [notes, setNotes] = useState("");
  const [newSubName, setNewSubName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    const d = item.data;
    setStatus(d.status);
    setPriority(d.priority);
    setDifficulty(d.difficulty);
    setEstimatedMinutes(d.estimatedMinutes);
    setActualMinutes(d.actualMinutes);
    setQuestionsPracticed(d.questionsPracticed);
    setAccuracyPct(
      d.accuracyPct !== null && d.accuracyPct !== undefined ? String(d.accuracyPct) : "",
    );
    setDateStarted(d.dateStarted ?? "");
    setDateCompleted(d.dateCompleted ?? "");
    setNotes(d.notes ?? "");
    if (item.kind === "topic") {
      setTargetWeek(item.data.targetWeek);
    }
  }, [item]);

  if (!item) return null;

  const d = item.data;
  const childSubtopics =
    item.kind === "topic"
      ? state.subtopics.filter((s) => s.topicId === d.id).sort((a, b) => a.order - b.order)
      : [];

  const handleSave = async (cascade = false) => {
    setSaving(true);
    const parsedAcc =
      accuracyPct.trim() === "" ? null : Math.min(100, Math.max(0, Number(accuracyPct)));
    const targetPhase: 1 | 2 | 3 | 4 | 5 =
      targetWeek <= 4 ? 1 : targetWeek <= 12 ? 2 : targetWeek <= 18 ? 3 : targetWeek <= 24 ? 4 : 5;

    const res = await updateTopicOrSubtopic(
      item.kind,
      d.id,
      {
        status,
        priority,
        difficulty,
        estimatedMinutes: Math.max(5, Number(estimatedMinutes) || 60),
        actualMinutes: Math.max(0, Number(actualMinutes) || 0),
        questionsPracticed: Math.max(0, Number(questionsPracticed) || 0),
        accuracyPct: parsedAcc,
        dateStarted: dateStarted.trim() || null,
        dateCompleted: dateCompleted.trim() || null,
        notes,
        ...(item.kind === "topic" ? { targetWeek, phase: targetPhase } : {}),
      },
      cascade,
    );
    setSaving(false);

    if (res.ok) {
      toast.success(`Saved updates for "${d.name}"`);
      onOpenChange(false);
    }
  };

  const handleAddSub = async () => {
    if (item.kind !== "topic" || !newSubName.trim()) return;
    const res = await addSubtopic(d.id, newSubName.trim());
    if (res.ok) {
      toast.success("Subtopic added");
      setNewSubName("");
    } else if (res.error) {
      toast.error(res.error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="primary">{item.kind === "topic" ? "Topic" : "Subtopic"}</Tag>
            <StatusTag status={d.status} />
            <Tag tone="muted">{d.revisionsCompleted} revisions logged</Tag>
          </div>
          <DialogTitle className="mt-1 text-lg">{d.name}</DialogTitle>
          <DialogDescription>
            Track study time, practice accuracy, target week, personal notes, and revision history.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TopicStatus)}
              className={field}
            >
              {ALL_TOPIC_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TopicPriority)}
              className={field}
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as TopicDifficulty)}
              className={field}
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          {item.kind === "topic" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Target Preparation Week (1–{state.settings.totalWeeks})
              </label>
              <input
                type="number"
                min={1}
                max={state.settings.totalWeeks}
                value={targetWeek}
                onChange={(e) =>
                  setTargetWeek(
                    Math.min(state.settings.totalWeeks, Math.max(1, Number(e.target.value) || 1)),
                  )
                }
                className={field}
              />
            </div>
          )}

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" /> Estimated Time (mins)
            </label>
            <input
              type="number"
              min={5}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 0)}
              className={field}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" /> Actual Study Time (mins)
            </label>
            <input
              type="number"
              min={0}
              value={actualMinutes}
              onChange={(e) => setActualMinutes(Number(e.target.value) || 0)}
              className={field}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Target className="size-3.5" /> Questions Practiced
            </label>
            <input
              type="number"
              min={0}
              value={questionsPracticed}
              onChange={(e) => setQuestionsPracticed(Number(e.target.value) || 0)}
              className={field}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <CheckCircle2 className="size-3.5" /> Accuracy %
            </label>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="e.g. 78"
              value={accuracyPct}
              onChange={(e) => setAccuracyPct(e.target.value)}
              className={field}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Calendar className="size-3.5" /> Date Started
            </label>
            <input
              type="date"
              value={dateStarted}
              onChange={(e) => setDateStarted(e.target.value)}
              className={field}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Calendar className="size-3.5" /> Date Completed
            </label>
            <input
              type="date"
              value={dateCompleted}
              onChange={(e) => setDateCompleted(e.target.value)}
              className={field}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <FileText className="size-3.5" /> Personal Notes & Key Formulas / Mistakes
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write summary notes, book references, common traps, or formulas..."
            className="w-full rounded-[10px] border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {item.kind === "topic" && (
          <div className="rounded-xl border bg-elevated/40 p-3">
            <p className="mb-2 text-xs font-semibold">Subtopics ({childSubtopics.length})</p>
            {childSubtopics.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {childSubtopics.map((sub) => (
                  <span
                    key={sub.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2 py-1 text-xs"
                  >
                    <span>{sub.name}</span>
                    <StatusTag status={sub.status} />
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddSub();
                  }
                }}
                placeholder="Add custom subtopic..."
                className={field}
              />
              <button
                type="button"
                onClick={() => void handleAddSub()}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[10px] border bg-card px-3 text-xs font-medium hover:bg-elevated"
              >
                <Plus className="size-3.5" /> Add
              </button>
            </div>
          </div>
        )}

        {d.revisionHistory && d.revisionHistory.length > 0 && (
          <div className="rounded-xl border bg-elevated/40 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
              <History className="size-3.5" /> Revision History
            </p>
            <ul className="space-y-1.5 text-xs">
              {d.revisionHistory.map((rh) => (
                <li
                  key={rh.id}
                  className="flex items-center justify-between rounded-lg bg-card px-2.5 py-1.5"
                >
                  <span>Revision #{rh.revisionNumber}</span>
                  <span className="text-muted-foreground">Completed {rh.completedDate}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-10 rounded-[10px] border px-4 text-sm font-medium hover:bg-elevated"
          >
            Cancel
          </button>
          {item.kind === "topic" &&
            childSubtopics.length > 0 &&
            (status === "Completed" || status === "Mastered") &&
            childSubtopics.some((s) => s.status !== "Completed" && s.status !== "Mastered") && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
                className="h-10 rounded-[10px] border border-primary bg-primary/10 px-4 text-sm font-medium text-primary hover:bg-primary/20"
              >
                Complete All Subtopics & Save
              </button>
            )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="h-10 rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

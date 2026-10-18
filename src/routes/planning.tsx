import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Mountain,
  CalendarRange,
  Sun,
  Grid2x2,
  Flag,
  NotebookPen,
  Plus,
  Trash2,
  Check,
  Shuffle,
  GripVertical,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  Pencil,
  X,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { PageHeader, Panel, SectionHeader, ProgressBar, Tag, EmptyState } from "@/components/common/ui";
import { useLocal } from "@/lib/use-local";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import {
  type DailyHistoryMap,
  getTodayDateKey,
  getYesterdayDateKey,
  formatFriendlyDate,
  getYesterdayPlanLog,
  cloneGoalsForToday,
  archivePlanToHistory,
} from "@/lib/daily-history";

export const Route = createFileRoute("/planning")({
  head: pageHead("Planning", "Monthly objectives, weekly outcomes, daily plans and a priority matrix."),
  component: Planning,
});

function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = result[i]!;
    result[i] = result[j]!;
    result[j] = temp;
  }
  return result;
}

export type Goal = { id: string; text: string; done: boolean; time?: string | undefined };
type Objective = { id: string; name: string; pct: number };
type TimeBlock = { id: string; time: string; text: string };
type Milestone = { id: string; date: string; title: string };

const matrixCategories = [
  { key: "ui", label: "Urgent & important", tone: "danger" as const },
  { key: "iu", label: "Important, not urgent", tone: "primary" as const },
  { key: "un", label: "Urgent, not important", tone: "warning" as const },
  { key: "nn", label: "Neither", tone: "muted" as const },
];

function Planning() {
  const [objectives, setObjectives] = useLocal<Objective[]>("planning-objectives", []);
  const [outcomes, setOutcomes] = useLocal<string[]>("planning-outcomes", []);
  const [goals, setGoals] = useLocal<Goal[]>("goals", []);
  const [legacyTodayPlan, setLegacyTodayPlan] = useLocal<TimeBlock[]>("planning-today-plan", []);
  const [matrix, setMatrix] = useLocal<Record<string, string[]>>("planning-matrix", {
    ui: [],
    iu: [],
    un: [],
    nn: [],
  });
  const [milestones, setMilestones] = useLocal<Milestone[]>("planning-milestones", []);
  const [reflection, setReflection] = useLocal("planning-reflection", "");

  // Everyday History & Daily Plan Integration
  const [dailyHistory, setDailyHistory] = useLocal<DailyHistoryMap>("daily-history-logs", {});
  const [dailyPlanDate, setDailyPlanDate] = useLocal<string>("daily-plan-date", "");
  const [dailyPlanMenuOpen, setDailyPlanMenuOpen] = useState(false);
  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey();

  const yesterdayLog = getYesterdayPlanLog(dailyHistory);
  const isNewDayDetected = Boolean(dailyPlanDate && dailyPlanDate < todayKey);

  const availableYesterdayGoals =
    dailyPlanDate && dailyPlanDate < todayKey && goals.length > 0
      ? goals
      : (dailyHistory[yesterdayKey]?.goals || yesterdayLog?.goals || []);

  const incompleteYesterdayCount = availableYesterdayGoals.filter((g) => !g.done).length;
  const totalYesterdayCount = availableYesterdayGoals.length;

  const handleFollowYesterdayPlan = (mode: "all" | "incomplete" = "all") => {
    if (availableYesterdayGoals.length === 0) {
      toast.info("No yesterday goals found to follow. You can create a new plan below!");
      return;
    }
    if (dailyPlanDate && dailyPlanDate < todayKey && goals.length > 0) {
      const archived = archivePlanToHistory(dailyPlanDate, goals, dailyHistory);
      setDailyHistory(archived);
    }
    const cloned = cloneGoalsForToday(availableYesterdayGoals, { onlyIncomplete: mode === "incomplete" });
    if (cloned.length === 0) {
      toast.info("All yesterday goals were completed! Great job. Follow all goals or start a fresh plan.");
      return;
    }
    setGoals(cloned);
    setDailyPlanDate(todayKey);
    setDailyPlanMenuOpen(false);
    toast.success(
      mode === "incomplete"
        ? `Carried over ${cloned.length} incomplete goals from yesterday!`
        : `Following yesterday's plan! ${cloned.length} goals reset for today.`
    );
  };

  const handleCreateNewPlan = () => {
    if (dailyPlanDate && dailyPlanDate < todayKey && goals.length > 0) {
      const archived = archivePlanToHistory(dailyPlanDate, goals, dailyHistory);
      setDailyHistory(archived);
      toast.info("Yesterday's plan has been logged to history.");
    } else if (goals.length > 0) {
      const archived = archivePlanToHistory(todayKey, goals, dailyHistory);
      setDailyHistory(archived);
    }
    setGoals([]);
    setDailyPlanDate(todayKey);
    setDailyPlanMenuOpen(false);
    toast.success("Started fresh! Add your new daily goals below.");
  };

  // Form states
  const [newObjName, setNewObjName] = useState("");
  const [newObjPct, setNewObjPct] = useState(0);
  const [showObjForm, setShowObjForm] = useState(false);

  const [newOutcome, setNewOutcome] = useState("");
  const [newPlanTime, setNewPlanTime] = useState("");
  const [newPlanText, setNewPlanText] = useState("");

  const [matrixInput, setMatrixInput] = useState("");
  const [matrixTarget, setMatrixTarget] = useState("ui");

  const [newMilestoneDate, setNewMilestoneDate] = useState("");
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");

  // Edit states for planning items
  const [editingObjId, setEditingObjId] = useState<string | null>(null);
  const [editingObjName, setEditingObjName] = useState("");
  const [editingObjPct, setEditingObjPct] = useState(0);

  const [editingOutcomeIdx, setEditingOutcomeIdx] = useState<number | null>(null);
  const [editingOutcomeText, setEditingOutcomeText] = useState("");

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editingGoalText, setEditingGoalText] = useState("");
  const [editingGoalTime, setEditingGoalTime] = useState("");

  const [editingMatrixKey, setEditingMatrixKey] = useState<string | null>(null);
  const [editingMatrixIdx, setEditingMatrixIdx] = useState<number | null>(null);
  const [editingMatrixText, setEditingMatrixText] = useState("");

  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editingMilestoneDate, setEditingMilestoneDate] = useState("");
  const [editingMilestoneTitle, setEditingMilestoneTitle] = useState("");

  // Reorder & shuffle states
  const [draggedGoalIdx, setDraggedGoalIdx] = useState<number | null>(null);
  const [draggedOutcomeIdx, setDraggedOutcomeIdx] = useState<number | null>(null);
  const [goalsOrderMenuOpen, setGoalsOrderMenuOpen] = useState(false);

  const moveGoal = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= goals.length) return;
    const updated = [...goals];
    const [moved] = updated.splice(fromIndex, 1);
    if (!moved) return;
    updated.splice(toIndex, 0, moved);
    setGoals(updated);
    toast.success("Goal order updated.");
  };

  const handleShuffleGoals = () => {
    if (goals.length < 2) {
      toast.info("Add at least 2 goals to shuffle.");
      return;
    }
    const shuffled = shuffleArray(goals);
    setGoals(shuffled);
    toast.success("Daily goals shuffled!");
  };

  const handleSortGoalsPendingFirst = () => {
    const sorted = [...goals].sort((a, b) => Number(a.done) - Number(b.done));
    setGoals(sorted);
    toast.success("Pending goals moved to top!");
  };

  const handleSortGoalsByTime = () => {
    const sorted = [...goals].sort((a, b) => {
      if (!a.time && !b.time) return 0;
      if (!a.time) return 1;
      if (!b.time) return -1;
      return a.time.localeCompare(b.time);
    });
    setGoals(sorted);
    toast.success("Goals sorted by time!");
  };

  const handleReverseGoals = () => {
    setGoals([...goals].reverse());
    toast.success("Goals order reversed!");
  };

  const moveOutcome = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= outcomes.length) return;
    const updated = [...outcomes];
    const [moved] = updated.splice(fromIndex, 1);
    if (!moved) return;
    updated.splice(toIndex, 0, moved);
    setOutcomes(updated);
    toast.success("Outcome reordered.");
  };

  const handleShuffleOutcomes = () => {
    if (outcomes.length < 2) {
      toast.info("Add at least 2 outcomes to shuffle.");
      return;
    }
    setOutcomes(shuffleArray(outcomes));
    toast.success("Weekly outcomes shuffled!");
  };

  // Seamlessly migrate any legacy planning-today-plan items into shared goals
  useEffect(() => {
    if (legacyTodayPlan.length > 0) {
      const toMigrate: Goal[] = legacyTodayPlan
        .filter((tp) => !goals.some((g) => g.text === tp.text))
        .map((tp) => ({
          id: tp.id || crypto.randomUUID(),
          text: tp.text,
          done: false,
          time: tp.time !== "Anytime" ? tp.time : undefined,
        }));
      if (toMigrate.length > 0) {
        setGoals([...goals, ...toMigrate]);
      }
      setLegacyTodayPlan([]);
    }
  }, [legacyTodayPlan, goals, setGoals, setLegacyTodayPlan]);

  const addObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newObjName.trim()) return;
    setObjectives([
      ...objectives,
      {
        id: crypto.randomUUID(),
        name: newObjName.trim(),
        pct: Math.min(100, Math.max(0, newObjPct)),
      },
    ]);
    setNewObjName("");
    setNewObjPct(0);
    setShowObjForm(false);
  };

  const addOutcome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOutcome.trim()) return;
    setOutcomes([...outcomes, newOutcome.trim()]);
    setNewOutcome("");
  };

  const addPlanGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanText.trim()) return;
    if (dailyPlanDate !== todayKey) {
      setDailyPlanDate(todayKey);
    }
    setGoals([
      ...goals,
      {
        id: crypto.randomUUID(),
        text: newPlanText.trim(),
        done: false,
        time: newPlanTime.trim() || undefined,
      },
    ]);
    setNewPlanText("");
    setNewPlanTime("");
  };

  const removeGoal = (id: string) => {
    setGoals(goals.filter((g) => g.id !== id));
  };

  const addMatrixItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matrixInput.trim()) return;
    const current = matrix[matrixTarget] || [];
    setMatrix({
      ...matrix,
      [matrixTarget]: [...current, matrixInput.trim()],
    });
    setMatrixInput("");
  };

  const removeMatrixItem = (catKey: string, idx: number) => {
    const current = matrix[catKey] || [];
    setMatrix({
      ...matrix,
      [catKey]: current.filter((_, i) => i !== idx),
    });
  };

  const addMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    setMilestones([
      ...milestones,
      {
        id: crypto.randomUUID(),
        date: newMilestoneDate.trim() || "Soon",
        title: newMilestoneTitle.trim(),
      },
    ]);
    setNewMilestoneTitle("");
    setNewMilestoneDate("");
  };

  const saveEditObjective = (id: string) => {
    const trimmed = editingObjName.trim();
    if (!trimmed) {
      toast.error("Objective title cannot be empty.");
      return;
    }
    setObjectives(
      objectives.map((o) =>
        o.id === id ? { ...o, name: trimmed, pct: Math.min(100, Math.max(0, editingObjPct)) } : o,
      ),
    );
    setEditingObjId(null);
    toast.success("Objective updated!");
  };

  const saveEditOutcome = (idx: number) => {
    const trimmed = editingOutcomeText.trim();
    if (!trimmed) {
      toast.error("Outcome cannot be empty.");
      return;
    }
    const updated = [...outcomes];
    updated[idx] = trimmed;
    setOutcomes(updated);
    setEditingOutcomeIdx(null);
    toast.success("Weekly outcome updated!");
  };

  const saveEditGoal = (id: string) => {
    const trimmed = editingGoalText.trim();
    if (!trimmed) {
      toast.error("Goal text cannot be empty.");
      return;
    }
    setGoals(
      goals.map((g) =>
        g.id === id ? { ...g, text: trimmed, time: editingGoalTime.trim() || undefined } : g,
      ),
    );
    setEditingGoalId(null);
    toast.success("Daily goal updated!");
  };

  const saveEditMatrixItem = (catKey: string, idx: number) => {
    const trimmed = editingMatrixText.trim();
    if (!trimmed) return;
    const current = matrix[catKey] || [];
    const updated = [...current];
    updated[idx] = trimmed;
    setMatrix({ ...matrix, [catKey]: updated });
    setEditingMatrixKey(null);
    setEditingMatrixIdx(null);
    toast.success("Matrix item updated!");
  };

  const saveEditMilestone = (id: string) => {
    const trimmed = editingMilestoneTitle.trim();
    if (!trimmed) return;
    setMilestones(
      milestones.map((m) =>
        m.id === id ? { ...m, title: trimmed, date: editingMilestoneDate.trim() || "Soon" } : m,
      ),
    );
    setEditingMilestoneId(null);
    toast.success("Milestone updated!");
  };

  return (
    <>
      <PageHeader title="Planning" description="From long-term goals to today's next step." />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Monthly objectives */}
        <Panel>
          <SectionHeader
            title="Monthly objectives"
            icon={Mountain}
            action={
              <button
                onClick={() => setShowObjForm(!showObjForm)}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <Plus className="size-3.5" /> Add
              </button>
            }
          />

          {showObjForm && (
            <form onSubmit={addObjective} className="mb-4 space-y-2 rounded-lg border bg-elevated/40 p-2.5 text-xs">
              <input
                value={newObjName}
                onChange={(e) => setNewObjName(e.target.value)}
                placeholder="Objective title"
                className="h-8 w-full rounded border bg-background px-2"
                required
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={newObjPct}
                  onChange={(e) => setNewObjPct(Number(e.target.value))}
                  placeholder="Progress %"
                  className="h-8 w-24 rounded border bg-background px-2"
                />
                <button type="submit" className="flex-1 rounded bg-primary py-1 font-medium text-primary-foreground">
                  Save
                </button>
              </div>
            </form>
          )}

          {objectives.length === 0 ? (
            <EmptyState text="No monthly objectives set yet." />
          ) : (
            <div className="space-y-4">
              {objectives.map((o) => {
                if (editingObjId === o.id) {
                  return (
                    <div key={o.id} className="rounded-lg border border-primary/40 bg-elevated/70 p-2.5 text-xs space-y-2">
                      <input
                        value={editingObjName}
                        onChange={(e) => setEditingObjName(e.target.value)}
                        placeholder="Objective title"
                        className="h-8 w-full rounded border bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        autoFocus
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editingObjPct}
                          onChange={(e) => setEditingObjPct(Number(e.target.value))}
                          placeholder="Progress %"
                          className="h-8 w-20 rounded border bg-background px-2 text-xs"
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                        <div className="flex-1" />
                        <button
                          type="button"
                          onClick={() => saveEditObjective(o.id)}
                          className="flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition-colors"
                        >
                          <Check className="size-3.5" /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingObjId(null)}
                          className="rounded border px-2 py-1 text-xs text-muted-foreground hover:bg-elevated transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={o.id} className="group relative">
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="font-medium">{o.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground text-xs">{o.pct}%</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingObjId(o.id);
                            setEditingObjName(o.name);
                            setEditingObjPct(o.pct);
                          }}
                          title="Edit objective"
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setObjectives(objectives.filter((x) => x.id !== o.id))}
                          title="Delete objective"
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-danger transition-colors"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    </div>
                    <ProgressBar value={o.pct} label={o.name} />
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Weekly outcomes */}
        <Panel>
          <SectionHeader
            title="This week's outcomes"
            icon={CalendarRange}
            action={
              <div className="flex items-center gap-1.5">
                {outcomes.length > 1 && (
                  <button
                    type="button"
                    onClick={handleShuffleOutcomes}
                    title="Shuffle weekly outcomes order"
                    className="flex items-center gap-1 rounded border border-border/80 bg-elevated/60 px-2 py-0.5 text-xs text-muted-foreground hover:bg-elevated hover:text-foreground transition-colors"
                  >
                    <Shuffle className="size-3 text-primary" />
                    <span>Shuffle</span>
                  </button>
                )}
                <Tag tone="primary">Weekly</Tag>
              </div>
            }
          />
          <form onSubmit={addOutcome} className="mb-3 flex gap-2">
            <input
              value={newOutcome}
              onChange={(e) => setNewOutcome(e.target.value)}
              placeholder="Add key outcome..."
              className="h-9 flex-1 rounded-md border bg-background px-2.5 text-xs outline-none"
            />
            <button type="submit" className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground">
              <Plus className="size-4" />
            </button>
          </form>

          {outcomes.length === 0 ? (
            <EmptyState text="No outcomes planned for this week yet." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {outcomes.map((item, idx) => {
                if (editingOutcomeIdx === idx) {
                  return (
                    <li key={idx} className="flex items-center gap-1.5 rounded border border-primary/40 bg-accent/20 p-1.5 text-xs">
                      <input
                        value={editingOutcomeText}
                        onChange={(e) => setEditingOutcomeText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveEditOutcome(idx);
                          } else if (e.key === "Escape") {
                            setEditingOutcomeIdx(null);
                          }
                        }}
                        className="h-7 flex-1 rounded border bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => saveEditOutcome(idx)}
                        title="Save outcome"
                        className="grid size-7 place-items-center rounded bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingOutcomeIdx(null)}
                        title="Cancel edit"
                        className="grid size-7 place-items-center rounded border text-muted-foreground hover:bg-elevated transition-colors"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  );
                }

                return (
                  <li
                    key={idx}
                    draggable
                    onDragStart={() => setDraggedOutcomeIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedOutcomeIdx !== null && draggedOutcomeIdx !== idx) {
                        moveOutcome(draggedOutcomeIdx, idx);
                      }
                      setDraggedOutcomeIdx(null);
                    }}
                    onDragEnd={() => setDraggedOutcomeIdx(null)}
                    className={cn(
                      "group flex items-center justify-between gap-2 border-b pb-1.5 last:border-b-0 rounded px-1.5 py-1 transition-colors hover:bg-elevated/40",
                      draggedOutcomeIdx === idx && "opacity-40 border border-dashed border-primary",
                    )}
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        className="cursor-grab text-muted-foreground/40 hover:text-foreground opacity-60 group-hover:opacity-100 transition-opacity"
                        title="Drag to reorder"
                      >
                        <GripVertical className="size-3.5" />
                      </span>
                      <span className="truncate">• {item}</span>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOutcomeIdx(idx);
                          setEditingOutcomeText(item);
                        }}
                        title="Edit outcome"
                        className="p-1 text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveOutcome(idx, idx - 1)}
                        title="Move up"
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                      >
                        <ChevronUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === outcomes.length - 1}
                        onClick={() => moveOutcome(idx, idx + 1)}
                        title="Move down"
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                      >
                        <ChevronDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutcomes(outcomes.filter((_, i) => i !== idx))}
                        className="p-1 text-muted-foreground hover:text-danger transition-colors"
                        title="Delete outcome"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Today's daily goals (Synced with Dashboard) */}
        <Panel>
          <SectionHeader
            title="Today's daily goals"
            icon={Sun}
            action={
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-medium">
                  {goals.filter((g) => g.done).length}/{goals.length} done
                </span>

                {/* Daily Plan Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setDailyPlanMenuOpen(!dailyPlanMenuOpen)}
                    className="flex items-center gap-1 rounded-md border border-border/80 bg-elevated/70 px-2 py-0.5 text-xs font-medium text-foreground hover:bg-elevated transition-colors"
                    title="Daily plan options"
                  >
                    <RotateCcw className="size-3 text-primary" />
                    <span>Daily Plan</span>
                  </button>
                  {dailyPlanMenuOpen && (
                    <div className="absolute right-0 top-full mt-1 z-30 w-56 rounded-xl border bg-popover p-1.5 shadow-xl text-xs space-y-0.5">
                      <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Daily Planning
                      </div>
                      {availableYesterdayGoals.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFollowYesterdayPlan("all")}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                          >
                            <RotateCcw className="size-3.5 text-primary" />
                            <span>Follow yesterday's plan ({totalYesterdayCount})</span>
                          </button>
                          {incompleteYesterdayCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleFollowYesterdayPlan("incomplete")}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-warning transition-colors"
                            >
                              <Check className="size-3.5" />
                              <span>Carry over unfinished ({incompleteYesterdayCount})</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleCreateNewPlan}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                      >
                        <Plus className="size-3.5 text-primary" />
                        <span>Start new plan (clear today)</span>
                      </button>
                    </div>
                  )}
                </div>

                {goals.length > 1 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setGoalsOrderMenuOpen(!goalsOrderMenuOpen)}
                      className="flex items-center gap-1 rounded-md border border-border/80 bg-elevated/70 px-2 py-0.5 text-xs font-medium text-foreground hover:bg-elevated transition-colors"
                      title="Shuffle & reorder goals"
                    >
                      <Shuffle className="size-3 text-primary" />
                      <span>Shuffle / Order</span>
                    </button>
                    {goalsOrderMenuOpen && (
                      <div className="absolute right-0 top-full mt-1 z-30 w-44 rounded-xl border bg-popover p-1.5 shadow-xl text-xs space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleShuffleGoals();
                            setGoalsOrderMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                        >
                          <Shuffle className="size-3.5 text-primary" />
                          <span>Shuffle randomly</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSortGoalsPendingFirst();
                            setGoalsOrderMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                        >
                          <Check className="size-3.5 text-warning" />
                          <span>Pending first</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSortGoalsByTime();
                            setGoalsOrderMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                        >
                          <Sun className="size-3.5 text-primary" />
                          <span>Sort by time</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleReverseGoals();
                            setGoalsOrderMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-elevated text-foreground transition-colors"
                        >
                          <ArrowUpDown className="size-3.5 text-muted-foreground" />
                          <span>Reverse order</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <Tag tone="success">Daily</Tag>
              </div>
            }
          />

          {/* New Day Banner in Planning */}
          {isNewDayDetected && (
            <div className="mb-3 rounded-xl border border-primary/30 bg-primary/10 p-2.5 text-xs space-y-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary shrink-0" />
                <span className="font-semibold text-foreground">
                  Every day goals are different:
                </span>
                <span className="text-muted-foreground truncate">
                  Yesterday's plan is logged in History.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {availableYesterdayGoals.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleFollowYesterdayPlan("all")}
                      className="flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 font-semibold text-primary-foreground hover:bg-primary-hover transition-colors"
                    >
                      <RotateCcw className="size-3" />
                      <span>Follow Yesterday ({totalYesterdayCount})</span>
                    </button>
                    {incompleteYesterdayCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleFollowYesterdayPlan("incomplete")}
                        className="flex items-center gap-1 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 font-semibold text-warning hover:bg-warning/20 transition-colors"
                      >
                        <span>Carry Over Unfinished ({incompleteYesterdayCount})</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={handleCreateNewPlan}
                  className="flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 font-semibold text-foreground hover:bg-elevated transition-colors"
                >
                  <Plus className="size-3 text-primary" />
                  <span>Create New Plan</span>
                </button>
              </div>
            </div>
          )}
          <form onSubmit={addPlanGoal} className="mb-3 flex gap-2">
            <input
              value={newPlanTime}
              onChange={(e) => setNewPlanTime(e.target.value)}
              placeholder="09:00"
              className="h-9 w-20 rounded-md border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <input
              value={newPlanText}
              onChange={(e) => setNewPlanText(e.target.value)}
              placeholder="Add daily goal or plan..."
              className="h-9 flex-1 rounded-md border bg-background px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              required
            />
            <button
              type="submit"
              className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
              aria-label="Add daily goal"
            >
              <Plus className="size-4" />
            </button>
          </form>

          {goals.length === 0 ? (
            <EmptyState text="No daily goals set for today. Add one above or from the dashboard." />
          ) : (
            <ul className="space-y-1.5">
              {goals.map((g, idx) => {
                if (editingGoalId === g.id) {
                  return (
                    <li
                      key={g.id}
                      className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-accent/20 p-1.5 text-xs transition-all"
                    >
                      <input
                        value={editingGoalTime}
                        onChange={(e) => setEditingGoalTime(e.target.value)}
                        placeholder="09:00"
                        className="h-8 w-16 rounded border bg-background px-1.5 text-xs font-mono outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                      <input
                        value={editingGoalText}
                        onChange={(e) => setEditingGoalText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveEditGoal(g.id);
                          } else if (e.key === "Escape") {
                            setEditingGoalId(null);
                          }
                        }}
                        placeholder="Goal description..."
                        className="h-8 flex-1 rounded border bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => saveEditGoal(g.id)}
                        title="Save goal"
                        className="grid size-8 place-items-center rounded bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGoalId(null)}
                        title="Cancel edit"
                        className="grid size-8 place-items-center rounded border text-muted-foreground hover:bg-elevated transition-colors"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  );
                }

                return (
                  <li
                    key={g.id}
                    draggable
                    onDragStart={() => setDraggedGoalIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedGoalIdx !== null && draggedGoalIdx !== idx) {
                        moveGoal(draggedGoalIdx, idx);
                      }
                      setDraggedGoalIdx(null);
                    }}
                    onDragEnd={() => setDraggedGoalIdx(null)}
                    className={cn(
                      "group flex min-h-9 items-center justify-between rounded-lg px-2 hover:bg-elevated transition-colors",
                      draggedGoalIdx === idx && "opacity-40 border border-dashed border-primary",
                    )}
                  >
                    <div
                      className="mr-1.5 cursor-grab text-muted-foreground/40 hover:text-foreground opacity-60 group-hover:opacity-100 transition-opacity"
                      title="Drag to reorder"
                    >
                      <GripVertical className="size-3.5" />
                    </div>
                    <label className="flex flex-1 cursor-pointer items-center gap-2.5 py-1">
                      <input
                        type="checkbox"
                        checked={g.done}
                        onChange={() =>
                          setGoals(goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)))
                        }
                        className="peer sr-only"
                      />
                      <span
                        className={cn(
                          "grid size-4.5 shrink-0 place-items-center rounded border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                          g.done ? "border-success bg-success text-background" : "border-border",
                        )}
                      >
                        {g.done && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      {g.time && (
                        <span className="rounded bg-elevated px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground tabular-nums">
                          {g.time}
                        </span>
                      )}
                      <span className={cn("text-sm flex-1", g.done && "text-muted-foreground line-through")}>
                        {g.text}
                      </span>
                    </label>

                    <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(g.id);
                          setEditingGoalText(g.text);
                          setEditingGoalTime(g.time || "");
                        }}
                        title="Edit goal"
                        className="p-1 text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveGoal(idx, idx - 1)}
                        title="Move up"
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                      >
                        <ChevronUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === goals.length - 1}
                        onClick={() => moveGoal(idx, idx + 1)}
                        title="Move down"
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
                      >
                        <ChevronDown className="size-3.5" />
                      </button>
                      <button
                        onClick={() => removeGoal(g.id)}
                        className="p-1 text-muted-foreground hover:text-danger transition-colors"
                        aria-label={`Delete ${g.text}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Priority matrix */}
        <Panel className="lg:col-span-2">
          <SectionHeader title="Priority matrix" icon={Grid2x2} />
          <form onSubmit={addMatrixItem} className="mb-4 flex flex-wrap gap-2 text-xs">
            <input
              value={matrixInput}
              onChange={(e) => setMatrixInput(e.target.value)}
              placeholder="Add item to quadrant..."
              className="h-9 min-w-48 flex-1 rounded-md border bg-background px-2.5"
            />
            <select
              value={matrixTarget}
              onChange={(e) => setMatrixTarget(e.target.value)}
              className="h-9 rounded-md border bg-background px-2"
            >
              {matrixCategories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <button type="submit" className="flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-primary-foreground">
              <Plus className="size-3.5" /> Add to matrix
            </button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2">
            {matrixCategories.map((q) => {
              const items = matrix[q.key] || [];
              return (
                <div key={q.key} className="rounded-xl bg-elevated p-4">
                  <Tag tone={q.tone}>{q.label}</Tag>
                  {items.length === 0 ? (
                    <p className="mt-3 text-xs text-muted-foreground italic">No items</p>
                  ) : (
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {items.map((i, idx) => {
                        if (editingMatrixKey === q.key && editingMatrixIdx === idx) {
                          return (
                            <li key={idx} className="flex items-center gap-1 rounded border border-primary/40 bg-accent/20 p-1">
                              <input
                                value={editingMatrixText}
                                onChange={(e) => setEditingMatrixText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    saveEditMatrixItem(q.key, idx);
                                  } else if (e.key === "Escape") {
                                    setEditingMatrixKey(null);
                                    setEditingMatrixIdx(null);
                                  }
                                }}
                                className="h-6 flex-1 rounded border bg-background px-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => saveEditMatrixItem(q.key, idx)}
                                title="Save"
                                className="grid size-6 place-items-center rounded bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
                              >
                                <Check className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMatrixKey(null);
                                  setEditingMatrixIdx(null);
                                }}
                                title="Cancel"
                                className="grid size-6 place-items-center rounded border text-muted-foreground hover:bg-elevated transition-colors"
                              >
                                <X className="size-3" />
                              </button>
                            </li>
                          );
                        }

                        return (
                          <li key={idx} className="group flex items-center justify-between">
                            <span className="truncate pr-1">• {i}</span>
                            <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMatrixKey(q.key);
                                  setEditingMatrixIdx(idx);
                                  setEditingMatrixText(i);
                                }}
                                title="Edit item"
                                className="p-0.5 text-muted-foreground hover:text-primary transition-colors"
                              >
                                <Pencil className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeMatrixItem(q.key, idx)}
                                title="Delete item"
                                className="p-0.5 text-muted-foreground hover:text-danger transition-colors"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-4">
          {/* Milestones */}
          <Panel>
            <SectionHeader title="Milestones" icon={Flag} />
            <form onSubmit={addMilestone} className="mb-3 flex gap-2">
              <input
                value={newMilestoneDate}
                onChange={(e) => setNewMilestoneDate(e.target.value)}
                placeholder="Date"
                className="h-8 w-20 rounded border bg-background px-2 text-xs"
              />
              <input
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                placeholder="Milestone"
                className="h-8 flex-1 rounded border bg-background px-2 text-xs"
              />
              <button type="submit" className="h-8 rounded bg-primary px-2.5 text-xs text-primary-foreground">
                <Plus className="size-3.5" />
              </button>
            </form>

            {milestones.length === 0 ? (
              <EmptyState text="No upcoming milestones set." />
            ) : (
              <div className="space-y-1.5 text-sm">
                {milestones.map((m) => {
                  if (editingMilestoneId === m.id) {
                    return (
                      <div key={m.id} className="flex items-center gap-1.5 rounded border border-primary/40 bg-accent/20 p-1.5 text-xs">
                        <input
                          value={editingMilestoneDate}
                          onChange={(e) => setEditingMilestoneDate(e.target.value)}
                          placeholder="Date"
                          className="h-7 w-20 rounded border bg-background px-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                        <input
                          value={editingMilestoneTitle}
                          onChange={(e) => setEditingMilestoneTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              saveEditMilestone(m.id);
                            } else if (e.key === "Escape") {
                              setEditingMilestoneId(null);
                            }
                          }}
                          placeholder="Milestone title"
                          className="h-7 flex-1 rounded border bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => saveEditMilestone(m.id)}
                          title="Save milestone"
                          className="grid size-7 place-items-center rounded bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMilestoneId(null)}
                          title="Cancel edit"
                          className="grid size-7 place-items-center rounded border text-muted-foreground hover:bg-elevated transition-colors"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div key={m.id} className="group flex items-center justify-between py-1 border-b last:border-b-0">
                      <span className="font-medium">{m.title}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">{m.date}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMilestoneId(m.id);
                            setEditingMilestoneDate(m.date);
                            setEditingMilestoneTitle(m.title);
                          }}
                          title="Edit milestone"
                          className="opacity-80 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          onClick={() => setMilestones(milestones.filter((x) => x.id !== m.id))}
                          title="Delete milestone"
                          className="opacity-80 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-danger transition-colors"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Weekly reflection */}
          <Panel>
            <SectionHeader title="Weekly reflection" icon={NotebookPen} />
            <textarea
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              rows={4}
              placeholder="What went well? What will you change next week? Reflect on your progress..."
              className="w-full rounded-lg border bg-background p-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </Panel>
        </div>
      </div>
    </>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  SquareCheckBig,
  Timer,
  Trash2,
} from "lucide-react";
import {
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  Row,
  SectionHeader,
  StatCard,
  Tag,
} from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import { useCds } from "@/lib/cds/cds-context";
import {
  addDaysIso,
  formatMinutesLabel,
  getPrepTimeline,
  getRevisionBuckets,
} from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import type { CdsStudyTask, StudyTaskType } from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/today")({
  head: pageHead(
    "Today's Study",
    "Daily UPSC CDS study planner, live timer, revision queue and end-of-day summary.",
  ),
  component: CdsTodayPage,
});

const field =
  "h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CdsTodayPage() {
  const {
    state,
    metrics,
    upsertStudyTask,
    deleteStudyTask,
    generateTodayTasks,
    completeDay,
    updateRevision,
    updateTopicOrSubtopic,
  } = useCds();

  const todayIso = getTodayIsoDate();
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const dayTimeline = useMemo(
    () => getPrepTimeline(state.settings, selectedDate),
    [state.settings, selectedDate],
  );

  const dayTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === selectedDate),
    [state.studyTasks, selectedDate],
  );

  const existingDayLog = useMemo(
    () => state.dailyLogs.find((l) => l.date === selectedDate),
    [state.dailyLogs, selectedDate],
  );

  const revBuckets = useMemo(
    () => getRevisionBuckets(state.revisions, selectedDate),
    [state.revisions, selectedDate],
  );
  const dueRevs = [...revBuckets.overdue, ...revBuckets.dueToday];

  const activeSubjects = useMemo(
    () => metrics.subjectStats.map((s) => s.subject),
    [metrics.subjectStats],
  );
  const subjectMap = useMemo(() => new Map(activeSubjects.map((s) => [s.id, s])), [activeSubjects]);

  // Add task form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSubjectId, setNewSubjectId] = useState<string>(activeSubjects[0]?.id ?? "subj_english");
  const [newTopicId, setNewTopicId] = useState<string>("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<StudyTaskType>("study");
  const [newPlannedMins, setNewPlannedMins] = useState(60);
  const [newQuestionsTarget, setNewQuestionsTarget] = useState(25);

  // Live running timer per task
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);
  const [tickSeconds, setTickSeconds] = useState(0);

  // Day notes & summary
  const [dayNotes, setDayNotes] = useState(existingDayLog?.notes ?? "");
  const [rescheduleTarget, setRescheduleTarget] = useState<Record<string, string>>({});

  useEffect(() => {
    setDayNotes(existingDayLog?.notes ?? "");
  }, [existingDayLog?.notes, selectedDate]);

  useEffect(() => {
    if (!runningTaskId) return undefined;
    const id = setInterval(() => setTickSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [runningTaskId]);

  const subjectTopics = useMemo(
    () => state.topics.filter((t) => t.subjectId === newSubjectId),
    [state.topics, newSubjectId],
  );

  const totalPlannedMinutes = dayTasks.reduce((a, t) => a + t.plannedMinutes, 0);
  const totalActualMinutes = dayTasks.reduce((a, t) => a + t.actualMinutes, 0);
  const totalQuestionsTarget = dayTasks.reduce((a, t) => a + t.questionsTarget, 0);
  const totalQuestionsDone = dayTasks.reduce((a, t) => a + t.questionsDone, 0);
  const completedTasksCount = dayTasks.filter((t) => t.status === "completed").length;
  const pendingTasksCount = dayTasks.filter((t) => t.status !== "completed").length;
  const dailyCompletionPct =
    dayTasks.length > 0 ? Math.round((completedTasksCount / dayTasks.length) * 100) : 0;

  const scheduledSubjects = useMemo(() => {
    const ids = new Set(dayTasks.map((t) => t.subjectId));
    return activeSubjects.filter((s) => ids.has(s.id));
  }, [dayTasks, activeSubjects]);

  const handleGenerate = async () => {
    const res = await generateTodayTasks(selectedDate);
    toast.success(`Loaded ${res.length} tasks for ${selectedDate}`);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const linkedTopic = state.topics.find((t) => t.id === newTopicId);
    const title = newTitle.trim() || (linkedTopic ? `Study: ${linkedTopic.name}` : "");
    if (!title) {
      toast.error("Enter a task title or select a syllabus topic.");
      return;
    }

    const task: CdsStudyTask = {
      id: `task_${selectedDate}_${Date.now()}`,
      date: selectedDate,
      weekNumber: dayTimeline.currentWeek,
      subjectId: newSubjectId,
      ...(linkedTopic ? { topicId: linkedTopic.id } : {}),
      title,
      type: newType,
      plannedMinutes: Math.max(10, Number(newPlannedMins) || 45),
      actualMinutes: 0,
      questionsTarget: Math.max(0, Number(newQuestionsTarget) || 0),
      questionsDone: 0,
      status: "pending",
      notes: "",
    };

    await upsertStudyTask(task);
    setNewTitle("");
    setNewTopicId("");
    setShowAddForm(false);
    toast.success("Added study task");
  };

  const handleStartPauseTimer = async (task: CdsStudyTask) => {
    if (runningTaskId === task.id) {
      // Pause & commit elapsed minutes
      const addedMinutes = Math.max(1, Math.round(tickSeconds / 60));
      setRunningTaskId(null);
      setTickSeconds(0);
      await upsertStudyTask({
        ...task,
        status: "paused",
        actualMinutes: task.actualMinutes + addedMinutes,
      });
      toast.info(`Paused "${task.title}" (+${addedMinutes}m logged)`);
    } else {
      if (runningTaskId) {
        const prev = dayTasks.find((t) => t.id === runningTaskId);
        if (prev) {
          const added = Math.max(1, Math.round(tickSeconds / 60));
          await upsertStudyTask({
            ...prev,
            status: "paused",
            actualMinutes: prev.actualMinutes + added,
          });
        }
      }
      setTickSeconds(0);
      setRunningTaskId(task.id);
      await upsertStudyTask({
        ...task,
        status: "in_progress",
        startedAt: task.startedAt ?? new Date().toISOString(),
      });
    }
  };

  const handleToggleComplete = async (task: CdsStudyTask) => {
    const markingDone = task.status !== "completed";
    let extraMins = 0;
    if (runningTaskId === task.id) {
      extraMins = Math.round(tickSeconds / 60);
      setRunningTaskId(null);
      setTickSeconds(0);
    }

    const nextActual =
      markingDone && task.actualMinutes + extraMins === 0
        ? task.plannedMinutes
        : task.actualMinutes + extraMins;
    const nextQDone =
      markingDone && task.questionsDone === 0 ? task.questionsTarget : task.questionsDone;

    await upsertStudyTask({
      ...task,
      status: markingDone ? "completed" : "pending",
      actualMinutes: nextActual,
      questionsDone: nextQDone,
      completedAt: markingDone ? new Date().toISOString() : undefined,
    });

    // Also update linked syllabus topic's actual time & questions if linked
    if (markingDone && task.topicId) {
      const linked = state.topics.find((t) => t.id === task.topicId);
      if (linked) {
        await updateTopicOrSubtopic("topic", linked.id, {
          status: linked.status === "Not Started" ? "In Progress" : linked.status,
          actualMinutes: linked.actualMinutes + nextActual,
          questionsPracticed: linked.questionsPracticed + nextQDone,
        });
      }
    }

    toast.success(markingDone ? `Completed "${task.title}"` : `Reopened "${task.title}"`);
  };

  const handleReschedule = async (task: CdsStudyTask) => {
    const targetDate = rescheduleTarget[task.id] || addDaysIso(selectedDate, 1);
    const targetTl = getPrepTimeline(state.settings, targetDate);
    await upsertStudyTask({
      ...task,
      date: targetDate,
      weekNumber: targetTl.currentWeek,
      status: "pending",
      carriedFromDate: task.date,
    });
    toast.success(`Rescheduled "${task.title}" to ${targetDate}`);
  };

  const handleMarkDayCompleted = async () => {
    await completeDay({
      date: selectedDate,
      dayNumber: dayTimeline.dayNumber,
      weekNumber: dayTimeline.currentWeek,
      completed: true,
      notes: dayNotes,
      totalPlannedMinutes,
      totalActualMinutes,
      tasksCompleted: completedTasksCount,
      tasksTotal: dayTasks.length,
      submittedAt: new Date().toISOString(),
    });
    toast.success(`Day ${dayTimeline.dayNumber} marked completed!`);
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="Today's Study Planner"
        description={`${selectedDate} · Day ${dayTimeline.dayNumber} of ${dayTimeline.totalDays} · Week ${dayTimeline.currentWeek} (${dayTimeline.currentPhase.title})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Select study date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="h-9 rounded-xl border bg-card px-3 text-xs font-medium outline-none"
            />
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-medium hover:bg-elevated"
            >
              <Sparkles className="size-3.5 text-primary" /> Auto-Plan from Syllabus
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
            >
              <Plus className="size-3.5" /> Add Task
            </button>
          </div>
        }
      />

      {/* Daily Stats */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Calendar}
          label="Daily Completion"
          value={`${dailyCompletionPct}%`}
          hint={`${completedTasksCount}/${dayTasks.length} tasks done`}
          tone={dailyCompletionPct === 100 && dayTasks.length > 0 ? "success" : "primary"}
        />
        <StatCard
          icon={Clock}
          label="Study Time (Actual / Target)"
          value={formatMinutesLabel(totalActualMinutes)}
          hint={`Planned ${formatMinutesLabel(totalPlannedMinutes || state.settings.dailyTargetMinutes)}`}
          tone="success"
        />
        <StatCard
          icon={SquareCheckBig}
          label="Practice Questions"
          value={`${totalQuestionsDone}/${totalQuestionsTarget || state.settings.dailyQuestionTarget}`}
          hint="Target questions today"
          tone="warning"
        />
        <StatCard
          icon={RotateCcw}
          label="Revisions Due"
          value={dueRevs.length}
          hint={`${revBuckets.overdue.length} overdue · ${revBuckets.dueToday.length} today`}
          tone={revBuckets.overdue.length > 0 ? "danger" : "primary"}
        />
      </div>

      {/* Scheduled Subjects Strip */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Subjects Scheduled:</span>
        {scheduledSubjects.length === 0 ? (
          <Tag tone="muted">None scheduled yet</Tag>
        ) : (
          scheduledSubjects.map((s) => (
            <Tag key={s.id} tone="primary">
              {s.name}
            </Tag>
          ))
        )}
        {existingDayLog?.completed && <Tag tone="success">Day Completed ✓</Tag>}
      </div>

      {/* Add Study Task Form */}
      {showAddForm && (
        <Panel className="mb-5">
          <SectionHeader title="Add Study Task" icon={Plus} />
          <form
            onSubmit={(e) => void handleAddTask(e)}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Subject</label>
              <select
                value={newSubjectId}
                onChange={(e) => {
                  setNewSubjectId(e.target.value);
                  setNewTopicId("");
                }}
                className={field}
              >
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs text-muted-foreground">
                Link Syllabus Topic (Optional)
              </label>
              <select
                value={newTopicId}
                onChange={(e) => {
                  setNewTopicId(e.target.value);
                  const t = state.topics.find((item) => item.id === e.target.value);
                  if (t && !newTitle) setNewTitle(`Study: ${t.name}`);
                }}
                className={field}
              >
                <option value="">Custom / General task</option>
                {subjectTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (Wk {t.targetWeek})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs text-muted-foreground">Task Title</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Solve 50 Trigonometry PYQs"
                className={field}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as StudyTaskType)}
                className={field}
              >
                <option value="study">Study</option>
                <option value="practice">Practice</option>
                <option value="revision">Revision</option>
                <option value="mock">Mock</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Planned Mins</label>
              <input
                type="number"
                min={5}
                value={newPlannedMins}
                onChange={(e) => setNewPlannedMins(Number(e.target.value) || 30)}
                className={field}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Questions Target</label>
              <input
                type="number"
                min={0}
                value={newQuestionsTarget}
                onChange={(e) => setNewQuestionsTarget(Number(e.target.value) || 0)}
                className={field}
              />
            </div>

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                className="h-10 rounded-[10px] bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                Add to Day Plan
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="h-10 rounded-[10px] border px-4 text-sm font-medium hover:bg-elevated"
              >
                Cancel
              </button>
            </div>
          </form>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Daily Task List */}
        <Panel className="lg:col-span-8">
          <SectionHeader
            title={`Study Tasks (${dayTasks.length})`}
            icon={Timer}
            action={
              runningTaskId && (
                <Tag tone="warning">
                  Timer Active · {Math.floor(tickSeconds / 60)}m {tickSeconds % 60}s
                </Tag>
              )
            }
          />

          {dayTasks.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No study tasks planned for {selectedDate} yet.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  <Sparkles className="size-3.5" /> Generate from Week {dayTimeline.currentWeek}{" "}
                  Syllabus
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-xs font-medium hover:bg-elevated"
                >
                  <Plus className="size-3.5" /> Add Custom Task
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {dayTasks.map((task) => {
                const subj = subjectMap.get(task.subjectId);
                const isRunning = runningTaskId === task.id;
                const isDone = task.status === "completed";

                return (
                  <div
                    key={task.id}
                    className={cn(
                      "rounded-2xl border bg-elevated/25 p-4 transition-colors",
                      isRunning && "border-primary bg-primary/5",
                      isDone && "opacity-75",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleComplete(task)}
                          aria-label={`Toggle complete ${task.title}`}
                          className={cn(
                            "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                            isDone
                              ? "border-success bg-success text-white"
                              : "border-border bg-card",
                          )}
                        >
                          {isDone && <CheckCircle2 className="size-3.5" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {subj && <Tag tone="primary">{subj.code}</Tag>}
                            <Tag tone={task.type === "revision" ? "warning" : "muted"}>
                              {task.type}
                            </Tag>
                            {task.status === "paused" && <Tag tone="warning">Paused</Tag>}
                            {task.carriedFromDate && (
                              <Tag tone="muted">From {task.carriedFromDate}</Tag>
                            )}
                          </div>
                          <p
                            className={cn(
                              "mt-1.5 font-medium",
                              isDone && "line-through text-muted-foreground",
                            )}
                          >
                            {task.title}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => void handleStartPauseTimer(task)}
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium",
                              isRunning
                                ? "bg-warning/15 text-warning hover:bg-warning/25"
                                : "bg-primary/10 text-primary hover:bg-primary/20",
                            )}
                          >
                            {isRunning ? (
                              <>
                                <Pause className="size-3.5" /> Pause
                              </>
                            ) : (
                              <>
                                <Play className="size-3.5" /> Start
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteStudyTask(task.id)}
                          aria-label="Delete task"
                          className="grid size-8 place-items-center rounded-lg border text-muted-foreground hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Time, Questions, Notes & Reschedule Controls */}
                    <div className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-4">
                      <div>
                        <label className="block text-[11px] text-muted-foreground">
                          Time Spent (Planned {task.plannedMinutes}m)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={task.actualMinutes}
                          onChange={(e) =>
                            void upsertStudyTask({
                              ...task,
                              actualMinutes: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground">
                          Questions Done (Target {task.questionsTarget})
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={task.questionsDone}
                          onChange={(e) =>
                            void upsertStudyTask({
                              ...task,
                              questionsDone: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground">Notes</label>
                        <input
                          value={task.notes}
                          placeholder="Quick note..."
                          onChange={(e) =>
                            void upsertStudyTask({
                              ...task,
                              notes: e.target.value,
                            })
                          }
                          className="mt-1 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground">
                          Reschedule
                        </label>
                        <div className="mt-1 flex gap-1">
                          <input
                            type="date"
                            value={rescheduleTarget[task.id] || addDaysIso(selectedDate, 1)}
                            onChange={(e) =>
                              setRescheduleTarget((p) => ({ ...p, [task.id]: e.target.value }))
                            }
                            className="h-8 min-w-0 flex-1 rounded-lg border bg-background px-1.5 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReschedule(task)}
                            className="h-8 shrink-0 rounded-lg border px-2 text-[11px] font-medium hover:bg-elevated"
                          >
                            Move
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Right Column: Due Revisions & End-of-Day Summary */}
        <div className="space-y-4 lg:col-span-4">
          <Panel>
            <SectionHeader title={`Due Revisions (${dueRevs.length})`} icon={RotateCcw} />
            {dueRevs.length === 0 ? (
              <EmptyState text="No revisions due on this date." />
            ) : (
              <div className="space-y-2">
                {dueRevs.map((rev) => {
                  const isOverdue = rev.scheduledDate < selectedDate;
                  return (
                    <Row key={rev.id} className="border bg-elevated/30">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{rev.topicName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Rev #{rev.revisionNumber} ({rev.intervalDays}d) ·{" "}
                          <span className={cn(isOverdue && "text-danger font-medium")}>
                            {isOverdue ? `Overdue (${rev.scheduledDate})` : "Due today"}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void updateRevision(rev.id, { status: "completed" });
                          toast.success(`Revision #${rev.revisionNumber} logged!`);
                        }}
                        className="h-7 shrink-0 rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/20"
                      >
                        Done
                      </button>
                    </Row>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel>
            <SectionHeader title="End-of-Day Summary" icon={CheckCircle2} />
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border bg-elevated/35 p-3 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Planned vs Actual Time</span>
                  <span className="font-mono font-semibold">
                    {formatMinutesLabel(totalActualMinutes)} /{" "}
                    {formatMinutesLabel(totalPlannedMinutes)}
                  </span>
                </div>
                <ProgressBar
                  value={
                    totalPlannedMinutes > 0
                      ? Math.min(100, Math.round((totalActualMinutes / totalPlannedMinutes) * 100))
                      : 0
                  }
                  tone="success"
                />
                <div className="flex justify-between text-xs pt-1">
                  <span className="text-muted-foreground">Completed vs Pending Tasks</span>
                  <span className="font-mono font-semibold">
                    {completedTasksCount} done · {pendingTasksCount} pending
                  </span>
                </div>
                <ProgressBar value={dailyCompletionPct} tone="primary" />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Daily Reflection / Notes
                </label>
                <textarea
                  rows={3}
                  value={dayNotes}
                  onChange={(e) => setDayNotes(e.target.value)}
                  placeholder="Summarize today's wins, blockers, or carryover items..."
                  className="w-full rounded-xl border bg-background p-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleMarkDayCompleted()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-success text-sm font-medium text-white hover:opacity-90"
              >
                <CheckCircle2 className="size-4" />
                {existingDayLog?.completed
                  ? "Update Completed Day Summary"
                  : "Mark Day as Completed"}
              </button>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

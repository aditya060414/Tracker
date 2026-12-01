import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  Layers,
  Play,
  RotateCcw,
  Target,
  TrendingUp,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
  computeMockAnalytics,
  formatMinutesLabel,
  generateWeeklyReport,
  getRevisionBuckets,
  isTopicCompleted,
} from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/")({
  head: pageHead(
    "CDS Preparation",
    "Personal UPSC CDS command center: syllabus, daily targets, revisions, and mock tests.",
  ),
  component: CdsDashboard,
});

function CdsDashboard() {
  const { state, metrics, timeline, generateTodayTasks, upsertStudyTask, updateRevision } =
    useCds();

  const todayIso = getTodayIsoDate();

  const todayTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === todayIso),
    [state.studyTasks, todayIso],
  );

  const revisionBuckets = useMemo(
    () => getRevisionBuckets(state.revisions, todayIso),
    [state.revisions, todayIso],
  );

  const weeklyReport = useMemo(
    () => generateWeeklyReport(state, timeline.currentWeek),
    [state, timeline.currentWeek],
  );

  const mockAnalytics = useMemo(
    () => computeMockAnalytics(state.mockTests, state.mistakes, state.subjects, state.topics),
    [state.mockTests, state.mistakes, state.subjects, state.topics],
  );

  // Fallen behind items: overdue revisions + uncompleted topics from earlier weeks
  const fallenBehindTopics = useMemo(() => {
    const activeIds = new Set(metrics.subjectStats.map((s) => s.subject.id));
    return state.topics
      .filter(
        (t) =>
          activeIds.has(t.subjectId) &&
          t.targetWeek < timeline.currentWeek &&
          !isTopicCompleted(t, state.subtopics),
      )
      .slice(0, 6);
  }, [metrics.subjectStats, state.topics, state.subtopics, timeline.currentWeek]);

  const subjectChartData = useMemo(
    () =>
      metrics.subjectStats.map((s) => ({
        name: s.subject.code,
        Completed: s.completionPct,
        Mastered: s.masteryPct,
      })),
    [metrics.subjectStats],
  );

  const dueRevisions = [...revisionBuckets.overdue, ...revisionBuckets.dueToday];

  const handleQuickGenerateToday = async () => {
    const created = await generateTodayTasks(todayIso);
    toast.success(`Prepared ${created.length} study & revision targets for today.`);
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="CDS Preparation"
        description={`${state.settings.entryPreference} Track · ${timeline.currentPhase.title} · ${timeline.daysRemaining} days remaining`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/cds/today"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              <Play className="size-4" /> Today&apos;s Study
            </Link>
            <Link
              to="/cds/syllabus"
              className="inline-flex h-10 items-center gap-2 rounded-xl border bg-card px-4 text-sm font-medium hover:bg-elevated"
            >
              <Layers className="size-4" /> Syllabus
            </Link>
          </div>
        }
      />

      {/* Core KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Target}
          label="Overall Syllabus Completed"
          value={`${metrics.completionPct}%`}
          hint={`${metrics.completedUnits}/${metrics.totalUnits} units · ${metrics.masteryPct}% mastered`}
          tone="primary"
        />
        <StatCard
          icon={Clock}
          label="Total Study Hours"
          value={`${metrics.totalStudyHours}h`}
          hint={`${metrics.totalQuestionsPracticed} Qs practiced`}
          tone="success"
        />
        <StatCard
          icon={Calendar}
          label={`Week ${timeline.currentWeek} of ${timeline.totalWeeks}`}
          value={`Day ${timeline.dayNumber}/${timeline.totalDays}`}
          hint={`${weeklyReport.completionRatePct}% weekly completion`}
          tone="warning"
        />
        <StatCard
          icon={BookOpen}
          label="Syllabus Remaining"
          value={metrics.remainingUnits}
          hint={`${metrics.inProgressUnits} in progress · ${metrics.needsRevisionUnits} to revise`}
          tone={metrics.needsRevisionUnits > 0 ? "danger" : "primary"}
        />
      </div>

      {/* 5-Question Immediate Readiness Strip */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel className="p-4">
          <p className="text-xs font-medium text-muted-foreground">1. Completed</p>
          <p className="font-display mt-1 text-2xl font-semibold text-success">
            {metrics.completedUnits}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {metrics.masteredUnits} mastered · {metrics.inProgressUnits} active
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-muted-foreground">2. Study Today</p>
          <p className="font-display mt-1 text-2xl font-semibold text-primary">
            {todayTasks.filter((t) => t.status !== "completed").length} tasks
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {todayTasks.filter((t) => t.status === "completed").length}/{todayTasks.length}{" "}
            completed today
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-muted-foreground">3. Fallen Behind</p>
          <p
            className={cn(
              "font-display mt-1 text-2xl font-semibold",
              fallenBehindTopics.length + revisionBuckets.overdue.length > 0
                ? "text-danger"
                : "text-success",
            )}
          >
            {fallenBehindTopics.length + revisionBuckets.overdue.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {fallenBehindTopics.length} backlog topics · {revisionBuckets.overdue.length} overdue
            rev
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-muted-foreground">4. Need to Revise</p>
          <p className="font-display mt-1 text-2xl font-semibold text-warning">
            {dueRevisions.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {revisionBuckets.upcoming.length} upcoming spaced revisions
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs font-medium text-muted-foreground">5. Syllabus Left</p>
          <p className="font-display mt-1 text-2xl font-semibold">
            {metrics.totalUnits > 0 ? Math.max(0, 100 - metrics.completionPct) : 0}%
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {metrics.remainingUnits} units across {metrics.subjectStats.length} subjects
          </p>
        </Panel>
      </div>

      {/* Main Grid: Subject Progress & Chart + Today's Targets */}
      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <SectionHeader
            title="Subject-wise Syllabus Progress vs Mastery"
            icon={TrendingUp}
            action={
              <Link
                to="/cds/syllabus"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open Syllabus <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          <div className="space-y-4">
            {metrics.subjectStats.map((s) => (
              <div key={s.subject.id} className="space-y-1.5 rounded-xl border bg-elevated/35 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag tone="primary">{s.subject.code}</Tag>
                    <span className="font-medium">{s.subject.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      {s.completedUnits}/{s.totalUnits} done ({s.completionPct}%)
                    </span>
                    <span className="text-success font-medium">{s.masteryPct}% mastered</span>
                  </div>
                </div>
                <ProgressBar
                  value={s.completionPct}
                  tone={s.completionPct >= 75 ? "success" : "primary"}
                  label={`${s.subject.name} completion`}
                />
                <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                  <span>In Progress: {s.inProgressUnits}</span>
                  <span>Remaining: {s.remainingUnits}</span>
                  <span>Time: {formatMinutesLabel(s.actualMinutes)}</span>
                  <span>Questions: {s.questionsPracticed}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="var(--muted-foreground)" fontSize={12} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                  }}
                />
                <Bar dataKey="Completed" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Mastered" fill="var(--success)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <SectionHeader
            title="Today's Study Targets"
            icon={CheckCircle2}
            action={
              <Link
                to="/cds/today"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Full Planner <ArrowRight className="size-3.5" />
              </Link>
            }
          />
          {todayTasks.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed p-5 text-center">
              <p className="text-sm text-muted-foreground">
                No study targets scheduled for today ({todayIso}) yet.
              </p>
              <button
                type="button"
                onClick={() => void handleQuickGenerateToday()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
              >
                <Flame className="size-3.5" /> Generate Today&apos;s Targets from Syllabus
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {todayTasks.slice(0, 6).map((task) => {
                const done = task.status === "completed";
                return (
                  <Row key={task.id} className="border bg-elevated/30">
                    <button
                      type="button"
                      onClick={() =>
                        void upsertStudyTask({
                          ...task,
                          status: done ? "pending" : "completed",
                          actualMinutes: done
                            ? task.actualMinutes
                            : Math.max(task.actualMinutes, task.plannedMinutes),
                          completedAt: done ? undefined : new Date().toISOString(),
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded-md border",
                          done ? "border-success bg-success text-white" : "border-border",
                        )}
                      >
                        {done && <CheckCircle2 className="size-3.5" />}
                      </span>
                      <span
                        className={cn(
                          "truncate text-sm",
                          done && "line-through text-muted-foreground",
                        )}
                      >
                        {task.title}
                      </span>
                    </button>
                    <Tag tone={task.type === "revision" ? "warning" : "muted"}>
                      {task.plannedMinutes}m
                    </Tag>
                  </Row>
                );
              })}
            </div>
          )}

          {/* Weekly Completion Rate Card */}
          <div className="mt-5 rounded-xl border bg-elevated/40 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Week {timeline.currentWeek} Completion Rate</span>
              <span className="font-mono font-semibold text-primary">
                {weeklyReport.completionRatePct}%
              </span>
            </div>
            <div className="mt-2">
              <ProgressBar value={weeklyReport.completionRatePct} tone="primary" />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
              <span>
                {weeklyReport.completedTopics.length}/{weeklyReport.plannedTopics.length} weekly
                topics
              </span>
              <span>{weeklyReport.totalStudyHours}h logged this week</span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Bottom Grid: Revisions Due, Fallen Behind, Mock Tests */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel>
          <SectionHeader
            title="Upcoming & Due Revisions"
            icon={RotateCcw}
            action={
              <Link
                to="/cds/revisions"
                className="text-xs font-medium text-primary hover:underline"
              >
                Manage
              </Link>
            }
          />
          {dueRevisions.length === 0 && revisionBuckets.upcoming.length === 0 ? (
            <EmptyState text="Complete any topic to auto-schedule 1d, 3d, 7d, 15d & 30d spaced revisions." />
          ) : (
            <div className="space-y-2">
              {[...dueRevisions, ...revisionBuckets.upcoming].slice(0, 5).map((rev) => {
                const isOverdue = rev.scheduledDate < todayIso;
                const isToday = rev.scheduledDate === todayIso;
                return (
                  <Row key={rev.id} className="border bg-elevated/30">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{rev.topicName}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>
                          Rev #{rev.revisionNumber} ({rev.intervalDays}d)
                        </span>
                        <span>·</span>
                        <span
                          className={cn(
                            isOverdue && "text-danger font-medium",
                            isToday && "text-warning font-medium",
                          )}
                        >
                          {isOverdue
                            ? `Overdue (${rev.scheduledDate})`
                            : isToday
                              ? "Due Today"
                              : rev.scheduledDate}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void updateRevision(rev.id, { status: "completed" });
                        toast.success(
                          `Logged Revision #${rev.revisionNumber} for ${rev.topicName}`,
                        );
                      }}
                      className="h-7 shrink-0 rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/20"
                    >
                      Revise
                    </button>
                  </Row>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel>
          <SectionHeader
            title="Backlog & Weak Areas"
            icon={AlertTriangle}
            action={
              <Link to="/cds/planner" className="text-xs font-medium text-primary hover:underline">
                Carry Forward
              </Link>
            }
          />
          {fallenBehindTopics.length === 0 ? (
            <EmptyState text="You are right on schedule! No pending topics from earlier weeks." />
          ) : (
            <div className="space-y-2">
              {fallenBehindTopics.map((t) => (
                <Row key={t.id} className="border bg-elevated/30">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Planned Week {t.targetWeek} · {t.priority} priority
                    </p>
                  </div>
                  <Tag tone="danger">Behind</Tag>
                </Row>
              ))}
            </div>
          )}
        </Panel>

        <Panel>
          <SectionHeader
            title="Mock Tests & Readiness"
            icon={ClipboardCheck}
            action={
              <Link to="/cds/mocks" className="text-xs font-medium text-primary hover:underline">
                Log Mock
              </Link>
            }
          />
          {state.mockTests.length === 0 ? (
            <EmptyState text="No mock tests logged yet. Record your sectional or full-length CDS mocks." />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border bg-elevated/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Tests Logged</p>
                  <p className="font-display text-xl font-semibold">{mockAnalytics.totalTests}</p>
                </div>
                <div className="rounded-xl border bg-elevated/40 p-3">
                  <p className="text-[11px] text-muted-foreground">Avg Accuracy</p>
                  <p className="font-display text-xl font-semibold text-primary">
                    {mockAnalytics.averageAccuracy}%
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                {mockAnalytics.last5Tests
                  .slice(-3)
                  .reverse()
                  .map((m) => (
                    <Row key={m.id} className="border bg-elevated/30">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{m.name}</p>
                        <p className="text-[11px] text-muted-foreground">{m.date}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs font-semibold">
                          {m.marksObtained}/{m.maxMarks}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{m.accuracyPct}% acc</p>
                      </div>
                    </Row>
                  ))}
              </div>
              {mockAnalytics.weakestSubject && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Award className="size-3.5 text-warning" />
                  Focus area:{" "}
                  <strong className="text-foreground">{mockAnalytics.weakestSubject}</strong>
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

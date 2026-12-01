import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  PieChart as PieIcon,
  Settings,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  SectionHeader,
  StatCard,
} from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import { PrepCalendar } from "@/components/cds/PrepCalendar";
import { useCds } from "@/lib/cds/cds-context";
import {
  addDaysIso,
  generateWeeklyReport,
  getActiveTrackableUnits,
  getRevisionBuckets,
} from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import type { CdsEntryType } from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/analytics")({
  head: pageHead(
    "CDS Analytics",
    "Syllabus charts, weekly hours, consistency, preparation calendar and CDS settings.",
  ),
  component: CdsAnalyticsPage,
});

const field =
  "h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CdsAnalyticsPage() {
  const { state, metrics, timeline, updateSettings } = useCds();
  const todayIso = getTodayIsoDate();

  const [entryPref, setEntryPref] = useState<CdsEntryType>(state.settings.entryPreference);
  const [mathEnabled, setMathEnabled] = useState<boolean>(state.settings.mathEnabled);
  const [prepStartDate, setPrepStartDate] = useState<string>(state.settings.prepStartDate);
  const [totalWeeks, setTotalWeeks] = useState<number>(state.settings.totalWeeks);
  const [dailyMins, setDailyMins] = useState<number>(state.settings.dailyTargetMinutes);
  const [dailyQs, setDailyQs] = useState<number>(state.settings.dailyQuestionTarget);

  const units = useMemo(
    () =>
      getActiveTrackableUnits(
        state.subjects,
        state.topics,
        state.subtopics,
        state.settings.mathEnabled,
      ),
    [state.subjects, state.topics, state.subtopics, state.settings.mathEnabled],
  );

  // 1. Overall Syllabus Completion Breakdown (Pie)
  const overallPieData = useMemo(
    () =>
      [
        { name: "Mastered", value: metrics.masteredUnits, color: "var(--success)" },
        {
          name: "Completed",
          value: Math.max(0, metrics.completedUnits - metrics.masteredUnits),
          color: "var(--primary)",
        },
        { name: "In Progress", value: metrics.inProgressUnits, color: "var(--warning)" },
        { name: "Needs Revision", value: metrics.needsRevisionUnits, color: "var(--danger)" },
        { name: "Not Started", value: metrics.notStartedUnits, color: "var(--muted-foreground)" },
      ].filter((d) => d.value > 0),
    [metrics],
  );

  // 2. Subject-wise Progress
  const subjectProgressData = useMemo(
    () =>
      metrics.subjectStats.map((s) => ({
        name: s.subject.code,
        Completion: s.completionPct,
        Mastery: s.masteryPct,
      })),
    [metrics.subjectStats],
  );

  // 3. Weekly Study Hours (around current week + active logged weeks)
  const weeklyHoursData = useMemo(() => {
    const startW = Math.max(1, timeline.currentWeek - 5);
    const endW = Math.min(
      state.settings.totalWeeks,
      Math.max(startW + 7, timeline.currentWeek + 2),
    );
    const arr = [];
    for (let w = startW; w <= endW; w++) {
      const rep = generateWeeklyReport(state, w);
      arr.push({
        week: `W${w}`,
        Hours: rep.totalStudyHours,
        TopicsDone: rep.completedTopics.length,
      });
    }
    return arr;
  }, [state, timeline.currentWeek]);

  // 4. Daily Consistency (last 14 days)
  const dailyConsistencyData = useMemo(() => {
    const arr = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDaysIso(todayIso, -i);
      const sessMins = state.studySessions
        .filter((s) => s.date === d)
        .reduce((a, s) => a + s.durationMinutes, 0);
      const taskMins = state.studyTasks
        .filter((t) => t.date === d)
        .reduce((a, t) => a + t.actualMinutes, 0);
      const mins = Math.max(sessMins, taskMins);
      arr.push({
        day: d.slice(5),
        Hours: Math.round((mins / 60) * 10) / 10,
      });
    }
    return arr;
  }, [state.studySessions, state.studyTasks, todayIso]);

  // 5. Mock Test Progression
  const mockTrendData = useMemo(
    () =>
      [...state.mockTests]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({
          name: m.date.slice(5),
          ScorePct: m.maxMarks > 0 ? Math.round((m.marksObtained / m.maxMarks) * 100) : 0,
        })),
    [state.mockTests],
  );

  // 6. Difficulty Distribution
  const difficultyData = useMemo(() => {
    const easy = units.filter((u) => u.difficulty === "Easy").length;
    const med = units.filter((u) => u.difficulty === "Medium").length;
    const hard = units.filter((u) => u.difficulty === "Hard").length;
    return [
      { name: "Easy", Count: easy, color: "var(--success)" },
      { name: "Medium", Count: med, color: "var(--warning)" },
      { name: "Hard", Count: hard, color: "var(--danger)" },
    ];
  }, [units]);

  // 7. Revision Completion Rate
  const revBuckets = useMemo(
    () => getRevisionBuckets(state.revisions, todayIso),
    [state.revisions, todayIso],
  );
  const totalRevs = state.revisions.length;
  const revRate = totalRevs > 0 ? Math.round((revBuckets.completed.length / totalRevs) * 100) : 0;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      entryPreference: entryPref,
      mathEnabled,
      prepStartDate,
      totalWeeks,
      dailyTargetMinutes: dailyMins,
      dailyQuestionTarget: dailyQs,
    });
    toast.success("Saved CDS preparation settings.");
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="CDS Analytics, Calendar & Settings"
        description="Track completion vs mastery, weekly hours, daily consistency, difficulty spread, and preparation calendar."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={PieIcon}
          label="Syllabus Completion"
          value={`${metrics.completionPct}%`}
          hint={`${metrics.masteryPct}% mastered`}
          tone="primary"
        />
        <StatCard
          icon={Clock}
          label="Total Study Hours"
          value={`${metrics.totalStudyHours}h`}
          hint={`Daily target: ${Math.round((state.settings.dailyTargetMinutes / 60) * 10) / 10}h`}
          tone="success"
        />
        <StatCard
          icon={Flame}
          label="Revision Completion Rate"
          value={`${revRate}%`}
          hint={`${revBuckets.completed.length}/${totalRevs} revisions done`}
          tone="warning"
        />
        <StatCard
          icon={CheckCircle2}
          label="Days Completed"
          value={state.dailyLogs.filter((l) => l.completed).length}
          hint={`Day ${timeline.dayNumber} of ${timeline.totalDays}`}
          tone="success"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <SectionHeader title="Overall Syllabus Status Distribution" icon={PieIcon} />
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={overallPieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                >
                  {overallPieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
            {overallPieData.map((d) => (
              <span key={d.name} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ backgroundColor: d.color }} />
                {d.name}: <strong className="text-foreground">{d.value}</strong>
              </span>
            ))}
          </div>
        </Panel>

        <Panel className="lg:col-span-7">
          <SectionHeader title="Subject-wise Progress vs Mastery" icon={BarChart3} />
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectProgressData} barGap={8}>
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
                <Bar dataKey="Completion" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Mastery" fill="var(--success)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionHeader title="Weekly Study Hours" icon={Clock} />
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyHoursData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="week" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                  }}
                />
                <Bar dataKey="Hours" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionHeader title="Daily Consistency (Last 14 Days)" icon={Flame} />
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyConsistencyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="day" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "10px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Hours"
                  stroke="var(--success)"
                  fill="var(--success)"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionHeader title="Mock Test Score Progression" icon={TrendingUp} />
          {mockTrendData.length === 0 ? (
            <EmptyState text="Log mock tests to visualize score progression over time." />
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mockTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis
                    domain={[0, 100]}
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ScorePct"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionHeader title="Topic Difficulty & Revision Rate" icon={BarChart3} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={difficultyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                    }}
                  />
                  <Bar dataKey="Count" radius={[6, 6, 0, 0]}>
                    {difficultyData.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-col justify-center space-y-3 rounded-xl border bg-elevated/35 p-4">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Revision Completion Rate
              </p>
              <p className="font-display text-3xl font-semibold text-primary">{revRate}%</p>
              <ProgressBar value={revRate} tone="success" />
              <p className="text-xs text-muted-foreground">
                {revBuckets.completed.length} completed · {revBuckets.overdue.length} overdue ·{" "}
                {revBuckets.upcoming.length} upcoming
              </p>
            </div>
          </div>
        </Panel>
      </div>

      {/* Preparation Calendar + CDS Settings */}
      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <SectionHeader title="Preparation Calendar" icon={CalendarDays} />
          <PrepCalendar />
        </Panel>

        <Panel className="lg:col-span-5">
          <SectionHeader title="CDS Preparation Settings" icon={Settings} />
          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                CDS Entry Preference
              </label>
              <select
                value={entryPref}
                onChange={(e) => {
                  const val = e.target.value as CdsEntryType;
                  setEntryPref(val);
                  setMathEnabled(val !== "OTA");
                }}
                className={field}
              >
                <option value="IMA">IMA — Indian Military Academy (Math Required)</option>
                <option value="INA">INA — Indian Naval Academy (Math Required)</option>
                <option value="AFA">AFA — Air Force Academy (Math Required)</option>
                <option value="OTA">OTA — Officers Training Academy (No Math)</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border bg-elevated/35 px-3 py-2.5 text-sm">
              <span>Include Elementary Mathematics</span>
              <input
                type="checkbox"
                checked={mathEnabled}
                onChange={(e) => setMathEnabled(e.target.checked)}
                className="size-4 accent-primary"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Prep Start Date</label>
                <input
                  type="date"
                  value={prepStartDate}
                  onChange={(e) => setPrepStartDate(e.target.value)}
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Total Weeks</label>
                <select
                  value={totalWeeks}
                  onChange={(e) => setTotalWeeks(Number(e.target.value))}
                  className={field}
                >
                  <option value={28}>28 Weeks (196 Days)</option>
                  <option value={29}>29 Weeks (203 Days)</option>
                  <option value={30}>30 Weeks (210 Days)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Daily Target Study (mins)
                </label>
                <input
                  type="number"
                  min={30}
                  max={960}
                  value={dailyMins}
                  onChange={(e) => setDailyMins(Number(e.target.value) || 240)}
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Daily Questions Target
                </label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={dailyQs}
                  onChange={(e) => setDailyQs(Number(e.target.value) || 60)}
                  className={field}
                />
              </div>
            </div>

            <button
              type="submit"
              className="h-10 w-full rounded-[10px] bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Save Preparation Settings
            </button>
          </form>
        </Panel>
      </div>
    </>
  );
}

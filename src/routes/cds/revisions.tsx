import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertCircle, Calendar, CheckCircle2, Flame, History, RotateCcw } from "lucide-react";
import {
  EmptyState,
  PageHeader,
  Panel,
  SectionHeader,
  StatCard,
  Tag,
} from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import { PriorityTag } from "@/components/cds/StatusBadge";
import { useCds } from "@/lib/cds/cds-context";
import { getRevisionBuckets } from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import type { CdsRevisionTask } from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/revisions")({
  head: pageHead(
    "Spaced Revisions",
    "1d, 3d, 7d, 15d and 30d spaced revision queue and topic revision history.",
  ),
  component: CdsRevisionsPage,
});

function CdsRevisionsPage() {
  const { state, metrics, updateRevision } = useCds();
  const todayIso = getTodayIsoDate();

  const activeSubjectIds = useMemo(
    () => new Set(metrics.subjectStats.map((s) => s.subject.id)),
    [metrics.subjectStats],
  );
  const subjectMap = useMemo(
    () => new Map(metrics.subjectStats.map((s) => [s.subject.id, s.subject])),
    [metrics.subjectStats],
  );

  const activeRevisions = useMemo(
    () => state.revisions.filter((r) => activeSubjectIds.has(r.subjectId)),
    [state.revisions, activeSubjectIds],
  );

  const buckets = useMemo(
    () => getRevisionBuckets(activeRevisions, todayIso),
    [activeRevisions, todayIso],
  );

  const [tab, setTab] = useState<"due" | "upcoming" | "completed">("due");
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});

  const totalScheduled = activeRevisions.length;
  const completionRate =
    totalScheduled > 0 ? Math.round((buckets.completed.length / totalScheduled) * 100) : 0;

  const dueCombined = [...buckets.overdue, ...buckets.dueToday];

  const renderRevisionRow = (rev: CdsRevisionTask, allowComplete: boolean) => {
    const subj = subjectMap.get(rev.subjectId);
    const isOverdue = rev.status === "pending" && rev.scheduledDate < todayIso;
    const isToday = rev.status === "pending" && rev.scheduledDate === todayIso;

    return (
      <div
        key={rev.id}
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-elevated/25 p-4",
          isOverdue && "border-danger/40 bg-danger/5",
          isToday && "border-warning/40 bg-warning/5",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {subj && <Tag tone="primary">{subj.code}</Tag>}
            <Tag tone="muted">
              Revision #{rev.revisionNumber} ({rev.intervalDays}d)
            </Tag>
            <PriorityTag priority={rev.priority} />
            {rev.priorityBoosted && (
              <Tag tone="danger">
                <Flame className="size-3" /> Boosted
              </Tag>
            )}
            {isOverdue && <Tag tone="danger">Overdue</Tag>}
            {isToday && <Tag tone="warning">Due Today</Tag>}
          </div>
          <p className="mt-1.5 font-medium">{rev.topicName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Scheduled: {rev.scheduledDate}
            {rev.completedDate ? ` · Completed: ${rev.completedDate}` : ""}
            {rev.notes ? ` · Note: ${rev.notes}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allowComplete && (
            <>
              <input
                type="date"
                aria-label={`Change revision date for ${rev.topicName}`}
                value={rev.scheduledDate}
                onChange={(e) => {
                  if (e.target.value) {
                    void updateRevision(rev.id, { scheduledDate: e.target.value });
                    toast.success(
                      `Rescheduled Revision #${rev.revisionNumber} to ${e.target.value}`,
                    );
                  }
                }}
                className="h-8 rounded-lg border bg-background px-2 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  void updateRevision(rev.id, {
                    priorityBoosted: !rev.priorityBoosted,
                    priority: !rev.priorityBoosted ? "High" : "Medium",
                  })
                }
                className={cn(
                  "h-8 rounded-lg border px-2.5 text-xs font-medium hover:bg-elevated",
                  rev.priorityBoosted && "border-danger/40 text-danger",
                )}
              >
                {rev.priorityBoosted ? "Boosted" : "Boost"}
              </button>
              <input
                value={noteInput[rev.id] ?? ""}
                onChange={(e) => setNoteInput((p) => ({ ...p, [rev.id]: e.target.value }))}
                placeholder="Revision note..."
                className="h-8 w-36 rounded-lg border bg-background px-2 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  void updateRevision(rev.id, {
                    status: "completed",
                    notes: noteInput[rev.id] ?? rev.notes,
                  });
                  toast.success(
                    `Completed Revision #${rev.revisionNumber} · Logged to topic history`,
                  );
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-success px-3 text-xs font-medium text-white hover:opacity-90"
              >
                <CheckCircle2 className="size-3.5" /> Complete
              </button>
            </>
          )}
          {!allowComplete && (
            <button
              type="button"
              onClick={() => void updateRevision(rev.id, { status: "pending" })}
              className="h-8 rounded-lg border px-2.5 text-xs hover:bg-elevated"
            >
              Reopen
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="Intelligent Revision Manager"
        description="Automated 1d, 3d, 7d, 15d & 30d spaced revisions linked directly to your syllabus topics."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={AlertCircle}
          label="Overdue Revisions"
          value={buckets.overdue.length}
          tone={buckets.overdue.length > 0 ? "danger" : "success"}
        />
        <StatCard
          icon={RotateCcw}
          label="Due Today"
          value={buckets.dueToday.length}
          tone="warning"
        />
        <StatCard
          icon={Calendar}
          label="Upcoming Scheduled"
          value={buckets.upcoming.length}
          tone="primary"
        />
        <StatCard
          icon={History}
          label="Revision Completion Rate"
          value={`${completionRate}%`}
          hint={`${buckets.completed.length}/${totalScheduled} completed`}
          tone="success"
        />
      </div>

      {/* Filter Tabs */}
      <div className="mb-4 inline-flex rounded-xl border bg-card p-1">
        <button
          type="button"
          onClick={() => setTab("due")}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
            tab === "due"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Due & Overdue ({dueCombined.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("upcoming")}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
            tab === "upcoming"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Upcoming ({buckets.upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("completed")}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
            tab === "completed"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Completed History ({buckets.completed.length})
        </button>
      </div>

      <Panel>
        <SectionHeader
          title={
            tab === "due"
              ? "Due & Overdue Spaced Revisions"
              : tab === "upcoming"
                ? "Upcoming Spaced Revisions"
                : "Completed Revision History"
          }
          icon={RotateCcw}
        />

        {tab === "due" &&
          (dueCombined.length === 0 ? (
            <EmptyState text="No overdue or due revisions right now. Mark syllabus topics Completed to auto-generate their 5-step spaced schedule." />
          ) : (
            <div className="space-y-3">{dueCombined.map((r) => renderRevisionRow(r, true))}</div>
          ))}

        {tab === "upcoming" &&
          (buckets.upcoming.length === 0 ? (
            <EmptyState text="No upcoming revisions queued yet." />
          ) : (
            <div className="space-y-3">
              {buckets.upcoming.map((r) => renderRevisionRow(r, true))}
            </div>
          ))}

        {tab === "completed" &&
          (buckets.completed.length === 0 ? (
            <EmptyState text="No completed revisions logged yet." />
          ) : (
            <div className="space-y-3">
              {buckets.completed.map((r) => renderRevisionRow(r, false))}
            </div>
          ))}
      </Panel>
    </>
  );
}

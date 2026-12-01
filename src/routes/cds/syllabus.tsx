import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  Filter,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { EmptyState, PageHeader, Panel, ProgressBar, Tag } from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import {
  ALL_TOPIC_STATUSES,
  DifficultyTag,
  PriorityTag,
  QuickStatusSelect,
  StatusTag,
} from "@/components/cds/StatusBadge";
import { TopicDetailDialog } from "@/components/cds/TopicDetailDialog";
import { useCds } from "@/lib/cds/cds-context";
import {
  formatMinutesLabel,
  getEffectiveTopicStatus,
  isSectionCompleted,
  isStatusCompleted,
  isTopicCompleted,
} from "@/lib/cds/engine";
import type { CdsSubtopic, CdsTopic, TopicStatus } from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/syllabus")({
  head: pageHead(
    "CDS Syllabus",
    "Complete UPSC CDS syllabus hierarchy with topic & subtopic tracking.",
  ),
  component: CdsSyllabusPage,
});

type SortMode = "order" | "priority" | "difficulty" | "week";

function CdsSyllabusPage() {
  const { state, metrics, updateSettings, updateTopicOrSubtopic, addSubtopic } = useCds();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TopicStatus>("all");
  const [sortBy, setSortBy] = useState<SortMode>("order");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({
    top_sci_physics: true,
    "top_sci-physics": true,
    "top_sci-chemistry": true,
    "top_sci-biology": true,
  });
  const [quickSubInput, setQuickSubInput] = useState<Record<string, string>>({});
  const [activeDialogItem, setActiveDialogItem] = useState<
    { kind: "topic"; data: CdsTopic } | { kind: "subtopic"; data: CdsSubtopic } | null
  >(null);

  const visibleSubjects = useMemo(() => {
    const enabled = state.subjects
      .filter((s) => (s.slug === "mathematics" ? state.settings.mathEnabled : s.enabled))
      .sort((a, b) => a.order - b.order);
    if (selectedSubjectId === "all") return enabled;
    return enabled.filter((s) => s.id === selectedSubjectId);
  }, [state.subjects, state.settings.mathEnabled, selectedSubjectId]);

  const prioRank: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
  const diffRank: Record<string, number> = { Hard: 0, Medium: 1, Easy: 2 };

  const sortTopics = (list: CdsTopic[]) => {
    const copy = [...list];
    if (sortBy === "priority") {
      copy.sort(
        (a, b) => (prioRank[a.priority] ?? 1) - (prioRank[b.priority] ?? 1) || a.order - b.order,
      );
    } else if (sortBy === "difficulty") {
      copy.sort(
        (a, b) =>
          (diffRank[a.difficulty] ?? 1) - (diffRank[b.difficulty] ?? 1) || a.order - b.order,
      );
    } else if (sortBy === "week") {
      copy.sort((a, b) => a.targetWeek - b.targetWeek || a.order - b.order);
    } else {
      copy.sort((a, b) => a.order - b.order);
    }
    return copy;
  };

  const toggleSection = (secId: string) => {
    setCollapsedSections((prev) => ({ ...prev, [secId]: !prev[secId] }));
  };

  const expandAll = () => setCollapsedSections({});
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const sec of state.sections) next[sec.id] = true;
    setCollapsedSections(next);
  };

  const handleTopicStatusChange = async (topic: CdsTopic, nextStatus: TopicStatus) => {
    const childSubs = state.subtopics.filter((s) => s.topicId === topic.id);
    if (
      childSubs.length > 0 &&
      isStatusCompleted(nextStatus) &&
      childSubs.some((s) => !isStatusCompleted(s.status))
    ) {
      // Cascade complete all child subtopics cleanly when user picks Completed/Mastered on parent
      const res = await updateTopicOrSubtopic("topic", topic.id, { status: nextStatus }, true);
      if (res.ok) {
        toast.success(
          `Marked "${topic.name}" and its ${childSubs.length} subtopics as ${nextStatus}`,
        );
      }
      return;
    }

    const res = await updateTopicOrSubtopic("topic", topic.id, { status: nextStatus });
    if (res.ok) {
      toast.success(
        isStatusCompleted(nextStatus)
          ? `"${topic.name}" marked ${nextStatus} · Spaced revisions scheduled`
          : `"${topic.name}" → ${nextStatus}`,
      );
    }
  };

  const handleSubtopicStatusChange = async (sub: CdsSubtopic, nextStatus: TopicStatus) => {
    const res = await updateTopicOrSubtopic("subtopic", sub.id, { status: nextStatus });
    if (res.ok) {
      toast.success(
        isStatusCompleted(nextStatus)
          ? `"${sub.name}" marked ${nextStatus} · Spaced revisions scheduled`
          : `"${sub.name}" → ${nextStatus}`,
      );
    }
  };

  const handleAddQuickSub = async (topicId: string) => {
    const text = (quickSubInput[topicId] ?? "").trim();
    if (!text) return;
    const res = await addSubtopic(topicId, text);
    if (res.ok) {
      setQuickSubInput((p) => ({ ...p, [topicId]: "" }));
      setExpandedTopics((p) => ({ ...p, [topicId]: true }));
      toast.success(`Added subtopic "${text}"`);
    } else if (res.error) {
      toast.error(res.error);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="CDS Syllabus Tracker"
        description="Subject → Section → Topic → Subtopic hierarchy. Update statuses inline or open any item for deep metrics."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void updateSettings({
                  mathEnabled: !state.settings.mathEnabled,
                  entryPreference: state.settings.mathEnabled ? "OTA" : "IMA",
                })
              }
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors",
                state.settings.mathEnabled
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "bg-card text-muted-foreground hover:bg-elevated",
              )}
            >
              Mathematics: {state.settings.mathEnabled ? "Enabled (IMA/INA/AFA)" : "Disabled (OTA)"}
            </button>
            <button
              type="button"
              onClick={expandAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-medium hover:bg-elevated"
            >
              <ChevronsUpDown className="size-3.5" /> Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-medium hover:bg-elevated"
            >
              <ChevronsDownUp className="size-3.5" /> Collapse All
            </button>
          </div>
        }
      />

      {/* Subject Progress Indicators */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.subjectStats.map((stat) => {
          const active = selectedSubjectId === stat.subject.id;
          return (
            <button
              key={stat.subject.id}
              type="button"
              onClick={() =>
                setSelectedSubjectId((prev) => (prev === stat.subject.id ? "all" : stat.subject.id))
              }
              className={cn(
                "rounded-2xl border bg-card p-4 text-left transition-all hover:border-primary/50",
                active && "border-primary ring-2 ring-primary/20",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag tone="primary">{stat.subject.code}</Tag>
                  <span className="font-semibold">{stat.subject.name}</span>
                </div>
                <span className="font-mono text-sm font-semibold">{stat.completionPct}%</span>
              </div>
              <div className="mt-3">
                <ProgressBar
                  value={stat.completionPct}
                  tone={stat.completionPct >= 75 ? "success" : "primary"}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {stat.completedUnits}/{stat.totalUnits} done
                </span>
                <span className="text-success">{stat.masteryPct}% mastered</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <Panel className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics or subtopics (e.g., Tenses, Parliament, Trigonometry)..."
              className="h-10 w-full rounded-[10px] border bg-background pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="size-4 shrink-0 text-muted-foreground" />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | TopicStatus)}
              className="h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All Statuses</option>
              {ALL_TOPIC_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <SlidersHorizontal className="size-4 shrink-0 text-muted-foreground" />
            <select
              aria-label="Sort topics"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="order">Syllabus Order</option>
              <option value="priority">Priority (High first)</option>
              <option value="difficulty">Difficulty (Hard first)</option>
              <option value="week">Target Week</option>
            </select>
          </div>

          <div className="flex items-center md:col-span-2">
            <select
              aria-label="Filter subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All Active Subjects</option>
              {state.subjects
                .filter((s) => (s.slug === "mathematics" ? state.settings.mathEnabled : s.enabled))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </Panel>

      {/* Hierarchical Syllabus List */}
      <div className="space-y-6">
        {visibleSubjects.map((subject) => {
          const subjectSections = state.sections
            .filter((sec) => sec.subjectId === subject.id)
            .sort((a, b) => a.order - b.order);

          return (
            <div key={subject.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Layers className="size-5 text-primary" />
                  <span>{subject.name}</span>
                </h2>
                <span className="text-xs text-muted-foreground">
                  {subjectSections.length} sections
                </span>
              </div>

              {subjectSections.map((section) => {
                const rawSectionTopics = state.topics.filter((t) => t.sectionId === section.id);
                const sectionDone = isSectionCompleted(section.id, state.topics, state.subtopics);
                const completedInSection = rawSectionTopics.filter((t) =>
                  isTopicCompleted(t, state.subtopics),
                ).length;
                const sectionPct =
                  rawSectionTopics.length > 0
                    ? Math.round((completedInSection / rawSectionTopics.length) * 100)
                    : 0;

                const filteredTopics = sortTopics(rawSectionTopics).filter((topic) => {
                  const childSubs = state.subtopics.filter((s) => s.topicId === topic.id);
                  const effStatus = getEffectiveTopicStatus(topic, state.subtopics);
                  const matchesStatus =
                    statusFilter === "all" ||
                    effStatus === statusFilter ||
                    childSubs.some((s) => s.status === statusFilter);
                  const matchesQuery =
                    !q ||
                    topic.name.toLowerCase().includes(q) ||
                    section.name.toLowerCase().includes(q) ||
                    childSubs.some((s) => s.name.toLowerCase().includes(q));
                  return matchesStatus && matchesQuery;
                });

                if (filteredTopics.length === 0) return null;
                const isCollapsed = Boolean(collapsedSections[section.id]);

                return (
                  <Panel key={section.id} className="p-0 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      className="flex w-full items-center justify-between gap-3 bg-elevated/40 px-4 py-3.5 text-left transition-colors hover:bg-elevated"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isCollapsed ? (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                        )}
                        <Tag tone={sectionDone ? "success" : "muted"}>{section.code}</Tag>
                        <span className="truncate font-semibold">{section.name}</span>
                        {sectionDone && <Tag tone="success">Section Completed</Tag>}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xs text-muted-foreground">
                          {completedInSection}/{rawSectionTopics.length} ({sectionPct}%)
                        </span>
                        <div className="hidden w-24 sm:block">
                          <ProgressBar
                            value={sectionPct}
                            tone={sectionDone ? "success" : "primary"}
                          />
                        </div>
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y">
                        {filteredTopics.map((topic) => {
                          const childSubs = state.subtopics
                            .filter((s) => s.topicId === topic.id)
                            .sort((a, b) => a.order - b.order);
                          const effStatus = getEffectiveTopicStatus(topic, state.subtopics);
                          const isExpanded =
                            Boolean(expandedTopics[topic.id]) ||
                            (childSubs.length > 0 && q.length > 0);

                          return (
                            <div key={topic.id} className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                  {childSubs.length > 0 ? (
                                    <button
                                      type="button"
                                      aria-label={`Toggle ${topic.name} subtopics`}
                                      onClick={() =>
                                        setExpandedTopics((p) => ({
                                          ...p,
                                          [topic.id]: !isExpanded,
                                        }))
                                      }
                                      className="grid size-6 shrink-0 place-items-center rounded-md hover:bg-elevated"
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="size-4 text-muted-foreground" />
                                      ) : (
                                        <ChevronRight className="size-4 text-muted-foreground" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="w-6 shrink-0 text-center text-xs text-muted-foreground">
                                      •
                                    </span>
                                  )}

                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-medium">{topic.name}</span>
                                      {childSubs.length > 0 && (
                                        <span className="text-xs text-muted-foreground">
                                          (
                                          {
                                            childSubs.filter((s) => isStatusCompleted(s.status))
                                              .length
                                          }
                                          /{childSubs.length} subtopics)
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                      <PriorityTag priority={topic.priority} />
                                      <DifficultyTag difficulty={topic.difficulty} />
                                      <span>Wk {topic.targetWeek}</span>
                                      <span>
                                        · Est {formatMinutesLabel(topic.estimatedMinutes)}
                                      </span>
                                      {topic.actualMinutes > 0 && (
                                        <span>
                                          · Spent {formatMinutesLabel(topic.actualMinutes)}
                                        </span>
                                      )}
                                      {topic.questionsPracticed > 0 && (
                                        <span>· {topic.questionsPracticed} Qs</span>
                                      )}
                                      {topic.accuracyPct !== null && (
                                        <span>· {topic.accuracyPct}% acc</span>
                                      )}
                                      {topic.revisionsCompleted > 0 && (
                                        <span>· {topic.revisionsCompleted} rev</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <QuickStatusSelect
                                    value={effStatus}
                                    onChange={(next) => void handleTopicStatusChange(topic, next)}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedTopics((p) => ({
                                        ...p,
                                        [topic.id]: !isExpanded,
                                      }))
                                    }
                                    title="Show / add subtopics"
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs hover:bg-elevated"
                                  >
                                    <Plus className="size-3.5" /> Subtopics
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveDialogItem({ kind: "topic", data: topic })
                                    }
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium hover:bg-elevated"
                                  >
                                    <FileText className="size-3.5" /> Details
                                  </button>
                                </div>
                              </div>

                              {/* Nested Subtopics */}
                              {isExpanded && (
                                <div className="mt-3 ml-8 space-y-2 border-l-2 border-border pl-4">
                                  {childSubs.map((sub) => (
                                    <div
                                      key={sub.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-elevated/30 px-3 py-2"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-sm font-medium">{sub.name}</span>
                                          <StatusTag status={sub.status} />
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                          <span>{sub.priority}</span>
                                          <span>· {sub.difficulty}</span>
                                          <span>
                                            · Est {formatMinutesLabel(sub.estimatedMinutes)}
                                          </span>
                                          {sub.questionsPracticed > 0 && (
                                            <span>· {sub.questionsPracticed} Qs</span>
                                          )}
                                          {sub.revisionsCompleted > 0 && (
                                            <span>· {sub.revisionsCompleted} rev</span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        <QuickStatusSelect
                                          value={sub.status}
                                          onChange={(next) =>
                                            void handleSubtopicStatusChange(sub, next)
                                          }
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setActiveDialogItem({ kind: "subtopic", data: sub })
                                          }
                                          className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs hover:bg-elevated"
                                        >
                                          <FileText className="size-3.5" /> Edit
                                        </button>
                                      </div>
                                    </div>
                                  ))}

                                  <div className="flex items-center gap-2 pt-1">
                                    <input
                                      value={quickSubInput[topic.id] ?? ""}
                                      onChange={(e) =>
                                        setQuickSubInput((p) => ({
                                          ...p,
                                          [topic.id]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          void handleAddQuickSub(topic.id);
                                        }
                                      }}
                                      placeholder={`Add subtopic under ${topic.name}...`}
                                      className="h-8 flex-1 rounded-lg border bg-background px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleAddQuickSub(topic.id)}
                                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/20"
                                    >
                                      <Plus className="size-3.5" /> Add
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          );
        })}

        {visibleSubjects.every(
          (subj) =>
            state.topics.filter(
              (t) => t.subjectId === subj.id && (!q || t.name.toLowerCase().includes(q)),
            ).length === 0,
        ) && <EmptyState text="No syllabus topics match your current search or filter." />}
      </div>

      <TopicDetailDialog
        open={Boolean(activeDialogItem)}
        onOpenChange={(v) => {
          if (!v) setActiveDialogItem(null);
        }}
        item={activeDialogItem}
      />
    </>
  );
}

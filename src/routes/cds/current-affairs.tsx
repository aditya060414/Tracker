import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCircle2, Newspaper, Plus, Search, Trash2 } from "lucide-react";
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
import { getMonthKeyFromDate } from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import type { CdsCurrentAffair, CurrentAffairCategory, TopicPriority } from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/current-affairs")({
  head: pageHead(
    "Current Affairs",
    "Month-wise UPSC CDS current affairs tracker with Defence focus.",
  ),
  component: CdsCurrentAffairsPage,
});

const CA_CATEGORIES: CurrentAffairCategory[] = [
  "National",
  "International",
  "Defence",
  "Economy",
  "Science and Technology",
  "Sports",
  "Awards",
  "Important Appointments",
];

const field =
  "h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CdsCurrentAffairsPage() {
  const { state, saveCurrentAffair, deleteCurrentAffair } = useCds();
  const todayIso = getTodayIsoDate();
  const currentMonth = getMonthKeyFromDate(todayIso);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [categoryFilter, setCategoryFilter] = useState<"all" | CurrentAffairCategory>("all");
  const [revisedFilter, setRevisedFilter] = useState<"all" | "revised" | "unrevised">("all");
  const [search, setSearch] = useState("");

  // Add form state
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState<CurrentAffairCategory>("Defence");
  const [importance, setImportance] = useState<TopicPriority>("High");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth, selectedMonth]);
    for (const entry of state.currentAffairs) {
      set.add(entry.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [state.currentAffairs, currentMonth, selectedMonth]);

  const monthEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.currentAffairs
      .filter((e) => {
        if (selectedMonth !== "all" && e.monthKey !== selectedMonth) return false;
        if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
        if (revisedFilter === "revised" && !e.revised) return false;
        if (revisedFilter === "unrevised" && e.revised) return false;
        if (
          q &&
          !e.title.toLowerCase().includes(q) &&
          !e.description.toLowerCase().includes(q) &&
          !e.notes.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.currentAffairs, selectedMonth, categoryFilter, revisedFilter, search]);

  const totalForMonth = state.currentAffairs.filter(
    (e) => selectedMonth === "all" || e.monthKey === selectedMonth,
  );
  const revisedCount = totalForMonth.filter((e) => e.revised).length;
  const defenceCount = totalForMonth.filter((e) => e.category === "Defence").length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a title.");
      return;
    }
    const monthKey = getMonthKeyFromDate(date || todayIso);
    const entry: CdsCurrentAffair = {
      id: `ca_${Date.now()}`,
      monthKey,
      date: date || todayIso,
      title: title.trim(),
      description: description.trim(),
      category,
      importance,
      revised: false,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    await saveCurrentAffair(entry);
    setSelectedMonth(monthKey);
    setTitle("");
    setDescription("");
    setNotes("");
    toast.success("Saved current affairs entry");
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="Month-wise Current Affairs Tracker"
        description="Organize National, International, Defence, Military Exercises, Economy, Science, Awards & Appointments month by month."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={Newspaper}
          label={selectedMonth === "all" ? "Total Entries" : `Entries (${selectedMonth})`}
          value={totalForMonth.length}
          tone="primary"
        />
        <StatCard
          icon={CheckCircle2}
          label="Revised"
          value={`${revisedCount}/${totalForMonth.length}`}
          hint={
            totalForMonth.length > 0
              ? `${Math.round((revisedCount / totalForMonth.length) * 100)}% revised`
              : "0%"
          }
          tone="success"
        />
        <StatCard
          icon={Newspaper}
          label="Defence & Armed Forces"
          value={defenceCount}
          hint="High-yield CDS category"
          tone="warning"
        />
      </div>

      {/* Month Pills */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedMonth("all")}
          className={cn(
            "h-8 rounded-xl border px-3 text-xs font-medium",
            selectedMonth === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-elevated",
          )}
        >
          All Months
        </button>
        {availableMonths.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSelectedMonth(m)}
            className={cn(
              "h-8 rounded-xl border px-3 text-xs font-medium",
              selectedMonth === m
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:bg-elevated",
            )}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Add Entry Form */}
        <Panel className="lg:col-span-4">
          <SectionHeader title="Add Current Affair" icon={Plus} />
          <form onSubmit={(e) => void handleAdd(e)} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Exercise Yudh Abhyas / DRDO Missile Test"
                className={field}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Importance</label>
                <select
                  value={importance}
                  onChange={(e) => setImportance(e.target.value as TopicPriority)}
                  className={field}
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CurrentAffairCategory)}
                className={field}
              >
                {CA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Description / Facts
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key facts, participants, location, significance..."
                className="w-full rounded-[10px] border bg-background p-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Personal Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Exam linkage or memory hook..."
                className={field}
              />
            </div>

            <button
              type="submit"
              className="h-10 w-full rounded-[10px] bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Save Current Affair
            </button>
          </form>
        </Panel>

        {/* Right: Filterable List */}
        <Panel className="lg:col-span-8">
          <SectionHeader title={`Entries (${monthEntries.length})`} icon={Newspaper} />

          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search current affairs..."
                className="h-9 w-full rounded-lg border bg-background pr-2 pl-8 text-xs outline-none"
              />
            </div>
            <select
              aria-label="Filter category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as "all" | CurrentAffairCategory)}
              className="h-9 rounded-lg border bg-background px-2 text-xs outline-none"
            >
              <option value="all">All Categories</option>
              {CA_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter revision status"
              value={revisedFilter}
              onChange={(e) => setRevisedFilter(e.target.value as "all" | "revised" | "unrevised")}
              className="h-9 rounded-lg border bg-background px-2 text-xs outline-none"
            >
              <option value="all">All Revision States</option>
              <option value="unrevised">Needs Revision</option>
              <option value="revised">Revised</option>
            </select>
          </div>

          {monthEntries.length === 0 ? (
            <EmptyState text="No current affairs entries found for this filter. Start adding Defence, National & International updates on the left." />
          ) : (
            <div className="space-y-3">
              {monthEntries.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "rounded-2xl border bg-elevated/25 p-4",
                    item.revised && "border-success/30 bg-success/5",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone="primary">{item.category}</Tag>
                        <PriorityTag priority={item.importance} />
                        <Tag tone="muted">{item.date}</Tag>
                        <Tag tone={item.revised ? "success" : "warning"}>
                          {item.revised ? "Revised" : "Pending Revision"}
                        </Tag>
                      </div>
                      <h4 className="mt-2 font-semibold">{item.title}</h4>
                      {item.description && (
                        <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                      )}
                      {item.notes && (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          <strong className="text-foreground">Notes:</strong> {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextRev = !item.revised;
                          void saveCurrentAffair({
                            ...item,
                            revised: nextRev,
                            revisedAt: nextRev ? todayIso : undefined,
                          });
                          toast.success(
                            nextRev ? "Marked as revised" : "Marked as pending revision",
                          );
                        }}
                        className={cn(
                          "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium",
                          item.revised
                            ? "border text-muted-foreground hover:bg-elevated"
                            : "bg-success text-white hover:opacity-90",
                        )}
                      >
                        <CheckCircle2 className="size-3.5" />
                        {item.revised ? "Unmark" : "Mark Revised"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCurrentAffair(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="grid size-8 place-items-center rounded-lg border text-muted-foreground hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

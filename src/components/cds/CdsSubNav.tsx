import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpenCheck,
  CalendarRange,
  ClipboardCheck,
  CloudCheck,
  Layers,
  Newspaper,
  RotateCcw,
  Shield,
} from "lucide-react";
import { useCds } from "@/lib/cds/cds-context";
import type { CdsEntryType } from "@/lib/cds/types";
import { cn } from "@/lib/utils";
import { Tag } from "@/components/common/ui";

const CDS_TABS = [
  { to: "/cds" as const, label: "Overview", icon: Shield, exact: true },
  { to: "/cds/today" as const, label: "Today's Study", icon: BookOpenCheck },
  { to: "/cds/syllabus" as const, label: "Syllabus", icon: Layers },
  { to: "/cds/planner" as const, label: "7-Month Planner", icon: CalendarRange },
  { to: "/cds/revisions" as const, label: "Revisions", icon: RotateCcw },
  { to: "/cds/mocks" as const, label: "Mock Tests", icon: ClipboardCheck },
  { to: "/cds/current-affairs" as const, label: "Current Affairs", icon: Newspaper },
  { to: "/cds/analytics" as const, label: "Analytics & Config", icon: BarChart3 },
];

export function CdsSubNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { state, timeline, isSynced, updateSettings } = useCds();

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            <Shield className="size-3.5" />
            UPSC CDS
          </span>
          <Tag tone="primary">
            Day {timeline.dayNumber} of {timeline.totalDays}
          </Tag>
          <Tag tone="muted">
            Week {timeline.currentWeek} / {timeline.totalWeeks}
          </Tag>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {timeline.currentPhase.title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border bg-elevated/60 px-2.5 py-1 text-xs">
            <span className="text-muted-foreground">Entry:</span>
            <select
              aria-label="CDS entry preference"
              value={state.settings.entryPreference}
              onChange={(e) => {
                const entry = e.target.value as CdsEntryType;
                void updateSettings({
                  entryPreference: entry,
                  mathEnabled: entry !== "OTA",
                });
              }}
              className="bg-transparent font-semibold text-foreground outline-none"
            >
              <option value="IMA" className="bg-card">
                IMA (Math On)
              </option>
              <option value="INA" className="bg-card">
                INA (Math On)
              </option>
              <option value="AFA" className="bg-card">
                AFA (Math On)
              </option>
              <option value="OTA" className="bg-card">
                OTA (Math Off)
              </option>
            </select>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium",
              isSynced ? "bg-success/15 text-success" : "bg-elevated text-muted-foreground",
            )}
            title={isSynced ? "Synced with MongoDB" : "Saved locally"}
          >
            <CloudCheck className="size-3.5" />
            {isSynced ? "Synced" : "Local"}
          </span>
        </div>
      </div>

      <nav
        aria-label="CDS Preparation sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {CDS_TABS.map((tab) => {
          const active = tab.exact ? path === tab.to : path.startsWith(tab.to);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-elevated hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

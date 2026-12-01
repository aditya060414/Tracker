import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildPreparationCalendar, formatMinutesLabel } from "@/lib/cds/engine";
import { useCds } from "@/lib/cds/cds-context";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function PrepCalendar() {
  const { state } = useCds();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const cells = useMemo(() => buildPreparationCalendar(state, year, month), [state, year, month]);

  const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-lg border hover:bg-elevated"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold">{monthLabel}</span>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Next month"
            className="grid size-8 place-items-center rounded-lg border hover:bg-elevated"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-success" /> Target Completed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-primary" /> Study Day
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-danger/70" /> Missed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-warning" /> Mock Test
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-chart-5" /> Revision
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 font-medium text-muted-foreground">
            {w}
          </div>
        ))}
        {cells.map((cell) => {
          const titleParts = [cell.date];
          if (cell.studyMinutes > 0)
            titleParts.push(`Studied ${formatMinutesLabel(cell.studyMinutes)}`);
          if (cell.completedTarget) titleParts.push("Daily target met");
          if (cell.hasMockTest) titleParts.push("Mock test taken");
          if (cell.hasRevision) titleParts.push("Revision logged");
          if (cell.isMissed) titleParts.push("Missed day");

          return (
            <div
              key={cell.date}
              title={titleParts.join(" · ")}
              className={cn(
                "relative flex h-12 flex-col items-center justify-center rounded-lg border text-xs transition-colors",
                !cell.inMonth && "opacity-35",
                cell.completedTarget
                  ? "border-success/40 bg-success/15 text-success font-semibold"
                  : cell.hasStudy
                    ? "border-primary/40 bg-primary/10 text-primary font-medium"
                    : cell.isMissed
                      ? "border-danger/30 bg-danger/10 text-danger"
                      : "bg-elevated/30 text-foreground",
              )}
            >
              <span>{cell.dayOfMonth}</span>
              {(cell.hasMockTest || cell.hasRevision) && (
                <div className="mt-0.5 flex items-center gap-1">
                  {cell.hasMockTest && <span className="size-1.5 rounded-full bg-warning" />}
                  {cell.hasRevision && <span className="size-1.5 rounded-full bg-chart-5" />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

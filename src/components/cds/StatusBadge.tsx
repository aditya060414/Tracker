import { Tag, type Tone } from "@/components/common/ui";
import type { TopicDifficulty, TopicPriority, TopicStatus } from "@/lib/cds/types";
import { cn } from "@/lib/utils";

export const ALL_TOPIC_STATUSES: TopicStatus[] = [
  "Not Started",
  "In Progress",
  "Completed",
  "Needs Revision",
  "Mastered",
];

export function getStatusTone(status: TopicStatus): "muted" | Tone {
  switch (status) {
    case "Mastered":
      return "success";
    case "Completed":
      return "primary";
    case "In Progress":
      return "warning";
    case "Needs Revision":
      return "danger";
    default:
      return "muted";
  }
}

export function getPriorityTone(priority: TopicPriority): "muted" | Tone {
  if (priority === "High") return "danger";
  if (priority === "Medium") return "warning";
  return "muted";
}

export function getDifficultyTone(difficulty: TopicDifficulty): "muted" | Tone {
  if (difficulty === "Hard") return "danger";
  if (difficulty === "Medium") return "warning";
  return "success";
}

export function StatusTag({ status }: { status: TopicStatus }) {
  return <Tag tone={getStatusTone(status)}>{status}</Tag>;
}

export function PriorityTag({ priority }: { priority: TopicPriority }) {
  return <Tag tone={getPriorityTone(priority)}>{priority}</Tag>;
}

export function DifficultyTag({ difficulty }: { difficulty: TopicDifficulty }) {
  return <Tag tone={getDifficultyTone(difficulty)}>{difficulty}</Tag>;
}

export function QuickStatusSelect({
  value,
  onChange,
  disabled,
  className,
}: {
  value: TopicStatus;
  onChange: (next: TopicStatus) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <select
      aria-label="Topic status"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as TopicStatus)}
      className={cn(
        "h-8 rounded-lg border bg-background px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
        value === "Mastered" && "border-success/40 text-success",
        value === "Completed" && "border-primary/40 text-primary",
        value === "In Progress" && "border-warning/40 text-warning",
        value === "Needs Revision" && "border-danger/40 text-danger",
        className,
      )}
    >
      {ALL_TOPIC_STATUSES.map((s) => (
        <option key={s} value={s} className="bg-card text-foreground">
          {s}
        </option>
      ))}
    </select>
  );
}

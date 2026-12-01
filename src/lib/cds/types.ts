export type CdsEntryType = "IMA" | "INA" | "AFA" | "OTA";

export type TopicStatus =
  "Not Started" | "In Progress" | "Completed" | "Needs Revision" | "Mastered";

export type TopicPriority = "High" | "Medium" | "Low";
export type TopicDifficulty = "Easy" | "Medium" | "Hard";

export type CdsSubjectSlug = "english" | "gk" | "mathematics";

export interface CdsSubject {
  id: string;
  userId?: string | undefined;
  slug: CdsSubjectSlug;
  name: string;
  code: string;
  order: number;
  isOptional: boolean;
  enabled: boolean;
}

export interface CdsSection {
  id: string;
  userId?: string | undefined;
  subjectId: string;
  code: string;
  name: string;
  order: number;
}

export interface RevisionHistoryEntry {
  id: string;
  revisionNumber: number;
  scheduledDate: string;
  completedDate: string;
  notes?: string | undefined;
  scorePct?: number | undefined;
}

export interface CdsTopic {
  id: string;
  userId?: string | undefined;
  subjectId: string;
  sectionId: string;
  slug: string;
  name: string;
  order: number;
  status: TopicStatus;
  priority: TopicPriority;
  difficulty: TopicDifficulty;
  estimatedMinutes: number;
  actualMinutes: number;
  dateStarted: string | null;
  dateCompleted: string | null;
  notes: string;
  questionsPracticed: number;
  accuracyPct: number | null;
  revisionsCompleted: number;
  revisionHistory: RevisionHistoryEntry[];
  phase: 1 | 2 | 3 | 4 | 5;
  targetWeek: number;
  isRequired: boolean;
  hasSubtopics?: boolean | undefined;
}

export interface CdsSubtopic {
  id: string;
  userId?: string | undefined;
  subjectId: string;
  sectionId: string;
  topicId: string;
  slug: string;
  name: string;
  order: number;
  status: TopicStatus;
  priority: TopicPriority;
  difficulty: TopicDifficulty;
  estimatedMinutes: number;
  actualMinutes: number;
  dateStarted: string | null;
  dateCompleted: string | null;
  notes: string;
  questionsPracticed: number;
  accuracyPct: number | null;
  revisionsCompleted: number;
  revisionHistory: RevisionHistoryEntry[];
  isRequired: boolean;
}

export type StudyTaskType = "study" | "practice" | "revision" | "mock";
export type StudyTaskStatus = "pending" | "in_progress" | "paused" | "completed" | "rescheduled";

export interface CdsStudyTask {
  id: string;
  userId?: string | undefined;
  date: string; // YYYY-MM-DD
  weekNumber: number;
  subjectId: string;
  topicId?: string | undefined;
  subtopicId?: string | undefined;
  title: string;
  type: StudyTaskType;
  plannedMinutes: number;
  actualMinutes: number;
  questionsTarget: number;
  questionsDone: number;
  status: StudyTaskStatus;
  notes: string;
  startedAt?: string | undefined;
  completedAt?: string | undefined;
  carriedFromDate?: string | undefined;
}

export interface CdsDailyLog {
  id?: string | undefined;
  userId?: string | undefined;
  date: string; // YYYY-MM-DD
  dayNumber: number;
  weekNumber: number;
  completed: boolean;
  notes: string;
  totalPlannedMinutes: number;
  totalActualMinutes: number;
  tasksCompleted: number;
  tasksTotal: number;
  submittedAt?: string | undefined;
}

export interface CdsStudySession {
  id: string;
  userId?: string | undefined;
  date: string; // YYYY-MM-DD
  weekNumber: number;
  subjectId: string;
  topicId?: string | undefined;
  subtopicId?: string | undefined;
  durationMinutes: number;
  questionsSolved: number;
  accuracyPct?: number | undefined;
  notes: string;
  createdAt: string;
}

export type RevisionStatus = "pending" | "completed" | "skipped";

export interface CdsRevisionTask {
  id: string;
  userId?: string | undefined;
  topicId: string;
  subtopicId?: string | undefined;
  subjectId: string;
  topicName: string;
  revisionNumber: number; // 1..5
  intervalDays: number; // 1, 3, 7, 15, 30
  scheduledDate: string; // YYYY-MM-DD
  originalDate: string; // YYYY-MM-DD
  status: RevisionStatus;
  priorityBoosted: boolean;
  priority: TopicPriority;
  completedDate: string | null;
  notes: string;
}

export interface SubjectMarkingRule {
  totalQuestions: number;
  maxMarks: number;
  correctMarks: number;
  incorrectPenalty: number; // positive number subtracted per wrong answer
}

export interface CdsMarkingScheme {
  english: SubjectMarkingRule;
  gk: SubjectMarkingRule;
  math: SubjectMarkingRule;
}

export interface CdsMockSectionScore {
  subjectId: string;
  subjectName: string;
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  timeMinutes: number;
}

export interface CdsMockTest {
  id: string;
  userId?: string | undefined;
  name: string;
  date: string; // YYYY-MM-DD
  testType: "full" | "sectional";
  subjectId?: string | undefined;
  source: string;
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  timeTakenMinutes: number;
  sections: CdsMockSectionScore[];
  weakTopicIds: string[];
  mistakesSummary: string;
  createdAt: string;
}

export type MistakeReason =
  "Conceptual Gap" | "Silly Mistake" | "Time Pressure" | "Guessing" | "Formula Forgotten";

export interface CdsMistakeEntry {
  id: string;
  userId?: string | undefined;
  mockTestId?: string | undefined;
  mockTestName?: string | undefined;
  subjectId: string;
  topicId?: string | undefined;
  topicName: string;
  questionSummary: string;
  yourAnswer: string;
  correctAnswer: string;
  reason: MistakeReason;
  notes: string;
  resolved: boolean;
  revisitCount: number;
  lastRevisitedAt?: string | undefined;
  createdAt: string;
}

export type CurrentAffairCategory =
  | "National"
  | "International"
  | "Defence"
  | "Economy"
  | "Science and Technology"
  | "Sports"
  | "Awards"
  | "Important Appointments";

export interface CdsCurrentAffair {
  id: string;
  userId?: string | undefined;
  monthKey: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  title: string;
  description: string;
  category: CurrentAffairCategory;
  importance: TopicPriority;
  revised: boolean;
  revisedAt?: string | undefined;
  notes: string;
  createdAt: string;
}

export interface CdsWeeklyPlan {
  id?: string | undefined;
  userId?: string | undefined;
  weekNumber: number;
  carriedForwardTopicIds: string[];
  notes: string;
  reviewed: boolean;
  reviewedAt?: string | undefined;
}

export interface CdsSettings {
  userId?: string | undefined;
  entryPreference: CdsEntryType;
  mathEnabled: boolean;
  prepStartDate: string; // YYYY-MM-DD
  totalWeeks: number; // 28..30 (default 30 = 210 days)
  dailyTargetMinutes: number; // e.g., 240 (4h)
  dailyQuestionTarget: number; // e.g., 60
  markingScheme: CdsMarkingScheme;
  initializedAt?: string | undefined;
}

export interface CdsState {
  settings: CdsSettings;
  subjects: CdsSubject[];
  sections: CdsSection[];
  topics: CdsTopic[];
  subtopics: CdsSubtopic[];
  studyTasks: CdsStudyTask[];
  dailyLogs: CdsDailyLog[];
  studySessions: CdsStudySession[];
  revisions: CdsRevisionTask[];
  mockTests: CdsMockTest[];
  mistakes: CdsMistakeEntry[];
  currentAffairs: CdsCurrentAffair[];
  weeklyPlans: CdsWeeklyPlan[];
}

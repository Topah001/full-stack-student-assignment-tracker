import type { Assignment, Course, Note, Quiz, QuizAttempt } from "@/db/schema";

export type CourseRef = { name: string; code: string | null; color: string | null } | null;

export type AssignmentRow = Assignment & { course: CourseRef };

export type CourseRow = Course & { assignmentCount: number; openCount: number };

export type NoteRow = Omit<Note, "createdAt" | "updatedAt" | "resources" | "keyPoints" | "keywords" | "topics"> & {
  createdAt: string;
  updatedAt: string;
  keyPoints: string[];
  keywords: { term: string; count: number }[];
  topics: string[];
  resources: { title: string; channel: string; url: string; topic: string; kind: string }[];
  course: CourseRef;
};

export type QuizRow = Quiz & {
  course: CourseRef;
  noteTitle: string | null;
  attemptCount: number;
  bestScore: number;
};

export type AttemptRow = Omit<QuizAttempt, "createdAt"> & { createdAt: string };

export type EmailRow = {
  id: string;
  provider: string;
  fromAddress: string;
  fromName: string;
  subject: string;
  body: string;
  receivedAt: string;
  category: string;
  importance: string;
  summary: string;
  actionItems: string[];
  extracted: {
    startsAt: string | null;
    allDay: boolean;
    location: string | null;
    courseCode: string | null;
    recurrence: { weekdays: number[]; hour: number; minute: number } | null;
    online: boolean;
  } | null;
};

export type ReminderRow = {
  id: string;
  emailId: string | null;
  courseId: string | null;
  kind: string;
  title: string;
  details: string;
  location: string;
  startsAt: string;
  done: boolean;
};

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
};

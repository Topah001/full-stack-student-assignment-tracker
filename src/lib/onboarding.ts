import { db } from "@/db";
import { assignments, courses, notifications } from "@/db/schema";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** Gives every brand new account a believable starting workspace. */
export async function createStarterWorkspace(userId: string): Promise<void> {
  const rows = await db
    .insert(courses)
    .values([
      { userId, name: "Introduction to Data Structures", code: "CS 101", instructor: "Dr. Maya Patel", color: "indigo", credits: 4 },
      { userId, name: "Academic Writing", code: "ENG 110", instructor: "S. Okonkwo", color: "emerald", credits: 2 },
    ])
    .returning();

  const cs = rows[0]?.id ?? null;
  const eng = rows[1]?.id ?? null;

  await db.insert(assignments).values([
    { userId, courseId: cs, title: "Big-O analysis worksheet", description: "Prove the time complexity of the five sorting implementations given in class.", type: "problem-set", status: "todo", priority: "high", progress: 10, estimatedHours: 3, dueAt: new Date(Date.now() + 3 * DAY) },
    { userId, courseId: cs, title: "Implement a linked list", description: "Singly linked list with insert, delete and reverse, plus unit tests.", type: "project", status: "in_progress", priority: "medium", progress: 45, estimatedHours: 4, dueAt: new Date(Date.now() + 20 * HOUR) },
    { userId, courseId: eng, title: "Argumentative essay draft", description: "1500 words on a technology-ethics question of your choice.", type: "essay", status: "todo", priority: "low", progress: 0, estimatedHours: 5, dueAt: new Date(Date.now() + 7 * DAY) },
  ]);

  await db.insert(notifications).values([
    {
      userId,
      type: "info",
      title: "Welcome to StudyForge 👋",
      body: "Add a course, drop in your lecture notes, and let StudyForge summarise them, build a practice test and find video lessons.",
      href: "/dashboard/notes",
      dedupeKey: `welcome:${userId}`,
    },
  ]);
}

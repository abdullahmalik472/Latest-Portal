import { query, exec, type SqlParam } from "../db/query.ts";
import type { CamelKeys, Serialized } from "../types/transform.ts";
import { clampLimit } from "./mappers.ts";

/** Shape of one row returned by SELECT below (snake_case, straight from MySQL). */
interface CourseRow {
  id: string;
  title: string;
  org_id: string;
  teacher_id: string;
  created_at: Date;
  org_name: string;
  teacher_name: string;
}

/** What the API returns: CourseRow with camelCase keys and dates as strings. Generated, never written by hand. */
export type Course = Serialized<CamelKeys<CourseRow>>;

function toCourse(r: CourseRow): Course {
  return {
    id: r.id,
    title: r.title,
    orgId: r.org_id,
    teacherId: r.teacher_id,
    orgName: r.org_name,
    teacherName: r.teacher_name,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

const SELECT = `SELECT c.id, c.title, c.org_id, c.teacher_id, c.created_at, o.name AS org_name, t.name AS teacher_name
                  FROM courses c
                  JOIN orgs o ON o.id = c.org_id
                  JOIN users t ON t.id = c.teacher_id`;

/** Where the next page starts: the (createdAt, id) of the last course on the current page. */
export interface CourseCursor { createdAt: string; id: string }

export const encodeCursor = (c: CourseCursor): string => Buffer.from(JSON.stringify([c.createdAt, c.id])).toString("base64url");

/** The cursor is opaque to clients. Anything we did not produce ourselves decodes to null (a 400, never a 500). */
export function decodeCursor(raw: string): CourseCursor | null {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof id !== "string" || typeof createdAt !== "string" || Number.isNaN(Date.parse(createdAt))) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

/**
 * Newest courses first, one page at a time (keyset pagination).
 *
 * ORDER BY created_at DESC, id DESC: id breaks ties between courses created in the same second, so every row
 * has exactly one position and a page boundary can never skip or repeat a course. The cursor condition
 * continues right after the last row of the previous page. With an org or teacher filter MySQL reads
 * ix_courses_org_created / ix_courses_teacher_created backwards (InnoDB appends the primary key to every
 * secondary index, so that is really (org_id, created_at, id)) and stops after limit + 1 rows: page 500 costs
 * the same as page 1. OFFSET would read and throw away every row before the page instead.
 */
export async function list({ orgId, teacherId, limit = 100, after }: {
  orgId?: string; teacherId?: string; limit?: number; after?: CourseCursor | null;
} = {}): Promise<{ courses: Course[]; nextCursor: string | null }> {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (orgId) { where.push("c.org_id = ?"); params.push(orgId); }
  if (teacherId) { where.push("c.teacher_id = ?"); params.push(teacherId); }
  if (after) {
    // Spelled out: MySQL does not turn the row constructor "(created_at, id) < (?, ?)" into an index range.
    const at = new Date(after.createdAt);
    where.push("(c.created_at < ? OR (c.created_at = ? AND c.id < ?))");
    params.push(at, at, after.id);
  }
  const size = clampLimit(limit, 500);
  // One extra row tells us whether a next page exists, without a COUNT(*).
  const rows = await query<CourseRow>(
    `${SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY c.created_at DESC, c.id DESC LIMIT ${size + 1}`,
    params,
  );
  const page = rows.slice(0, size).map(toCourse);
  const last = page.at(-1);
  return { courses: page, nextCursor: rows.length > size && last ? encodeCursor(last) : null };
}

export async function insert({ id, orgId, teacherId, title, createdAt }: {
  id: string; orgId: string; teacherId: string; title: string; createdAt: Date;
}): Promise<Course> {
  await exec("INSERT INTO courses (id, org_id, teacher_id, title, created_at) VALUES (?, ?, ?, ?, ?)", [
    id, orgId, teacherId, title, createdAt,
  ]);
  const [row] = await query<CourseRow>(`${SELECT} WHERE c.id = ?`, [id]);
  return toCourse(row);
}

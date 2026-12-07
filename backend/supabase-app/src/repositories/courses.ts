import type { Db } from "../db/pg.ts";
import type { CamelKeys, Serialized } from "../types/transform.ts";

/** The API fields of a course, written once in snake_case. */
interface CourseFields {
  id: string;
  title: string;
  org_id: string;
  teacher_id: string;
  org_name: string | null;
  teacher_name: string | null;
  created_at: Date;
}

/** What the API returns: camelCase keys and dates as strings. Generated, never written by hand. */
export type Course = Serialized<CamelKeys<CourseFields>>;

/** One row of SELECT below. org_name / teacher_name are null if RLS hides that org or teacher. */
type CourseRow = CourseFields;

function toCourse(r: CourseRow): Course {
  return {
    id: r.id,
    title: r.title,
    orgId: r.org_id,
    teacherId: r.teacher_id,
    orgName: r.org_name,
    teacherName: r.teacher_name,
    createdAt: r.created_at.toISOString(),
  };
}

// LEFT JOIN: joined rows go through RLS too, so an inner join could silently drop courses.
const SELECT = `select c.id, c.title, c.org_id, c.teacher_id, c.created_at, o.name as org_name, t.name as teacher_name
                  from public.courses c
                  left join public.orgs  o on o.id = c.org_id
                  left join public.users t on t.id = c.teacher_id`;

/** Runs as the signed-in user (db from asUser): RLS limits the rows; the filters narrow them further. */
export async function list(db: Db, { orgId, teacherId }: { orgId?: string; teacherId?: string } = {}): Promise<Course[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (orgId) where.push(`c.org_id = $${params.push(orgId)}`);
  if (teacherId) where.push(`c.teacher_id = $${params.push(teacherId)}`);
  const { rows } = await db.query<CourseRow>(
    `${SELECT} ${where.length ? `where ${where.join(" and ")}` : ""} order by c.created_at desc`,
    params,
  );
  return rows.map(toCourse);
}

/** Checked twice by the database: RLS (courses_insert) and the courses_teacher_in_org trigger. */
export async function insert(db: Db, { id, orgId, teacherId, title, createdAt }: {
  id: string; orgId: string; teacherId: string; title: string; createdAt: Date;
}): Promise<Course> {
  await db.query("insert into public.courses (id, org_id, teacher_id, title, created_at) values ($1, $2, $3, $4, $5)", [
    id, orgId, teacherId, title, createdAt,
  ]);
  const { rows } = await db.query<CourseRow>(`${SELECT} where c.id = $1`, [id]);
  return toCourse(rows[0]);
}

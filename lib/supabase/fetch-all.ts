// PostgREST caps a single response at 1000 rows (Supabase's default
// max-rows), silently -- a plain .select() on a big table just returns the
// first 1000 and no error. Attendance (students x sessions) and score tables
// (students x items) pass that within a semester for one class, and much
// sooner across all of a teacher's classes, which made dashboard stats and
// computed grades quietly use partial data. Anything that can grow like that
// is read through this helper instead.
//
// `build` must return the same query each call with .range(from, to)
// applied, and should be ordered on a unique column (e.g. .order("id")) so
// pages don't overlap or skip rows.
export const PAGE_SIZE = 1000;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/**
 * Reads every page of a query. Resolves to the same `{ data, error }` shape
 * as a single Supabase query (data is null on error), so it drops into
 * existing destructuring and Promise.all calls unchanged.
 */
export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<PageResult<T>> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

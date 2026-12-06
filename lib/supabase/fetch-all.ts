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
// The first page is read alone (most queries fit in it). Past that, pages
// are requested in waves of WAVE at a time instead of one after the other:
// a teacher's attendance runs to 10,000+ rows, and fetching those page by
// page made every dashboard load wait on a dozen back-to-back database
// round trips. A wave stops the read at the first short page; rows keep
// their page order either way.
const WAVE = 4;

export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<PageResult<T>> {
  const first = await build(0, PAGE_SIZE - 1);
  if (first.error) return { data: null, error: first.error };
  const rows: T[] = [...(first.data ?? [])];
  if (!first.data || first.data.length < PAGE_SIZE) return { data: rows, error: null };

  for (let page = 1; ; page += WAVE) {
    const pages = await Promise.all(
      Array.from({ length: WAVE }, (_, i) => {
        const from = (page + i) * PAGE_SIZE;
        return build(from, from + PAGE_SIZE - 1);
      }),
    );
    for (const { data, error } of pages) {
      if (error) return { data: null, error };
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
    }
  }
}

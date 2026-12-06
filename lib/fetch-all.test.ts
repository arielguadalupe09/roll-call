import { describe, expect, it } from "vitest";
import { fetchAllRows, PAGE_SIZE } from "./supabase/fetch-all";

function table(n: number) {
  const rows = Array.from({ length: n }, (_, i) => i);
  const calls: number[] = [];
  const build = async (from: number, to: number) => {
    calls.push(from);
    return { data: rows.slice(from, to + 1), error: null };
  };
  return { build, calls };
}

describe("fetchAllRows", () => {
  it("reads a small table in one request", async () => {
    const t = table(10);
    expect((await fetchAllRows(t.build)).data).toHaveLength(10);
    expect(t.calls).toEqual([0]);
  });

  it("reads a big table fully, in order, in parallel waves", async () => {
    const n = PAGE_SIZE * 11 + 790;
    const t = table(n);
    const { data } = await fetchAllRows(t.build);
    expect(data).toHaveLength(n);
    expect(data!.every((v, i) => v === i)).toBe(true);
    // 1 + two waves of 4 + a third wave that finds the short page.
    expect(t.calls.length).toBe(13);
  });

  it("handles an exact multiple of the page size", async () => {
    const t = table(PAGE_SIZE * 2);
    expect((await fetchAllRows(t.build)).data).toHaveLength(PAGE_SIZE * 2);
  });

  it("returns the error of any page", async () => {
    const build = async (from: number) =>
      from === PAGE_SIZE * 2
        ? { data: null, error: { message: "boom" } }
        : { data: Array.from({ length: PAGE_SIZE }, () => 0), error: null };
    expect(await fetchAllRows(build)).toEqual({ data: null, error: { message: "boom" } });
  });
});

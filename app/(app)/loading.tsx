// Shown the moment any signed-in page is opened, while its data loads on
// the server -- so a click gets instant feedback instead of the old page
// sitting there. The sidebar and top bar stay put (they're the layout);
// only the page area shows this. The dashboard has its own animated one.
export default function AppLoading() {
  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10" role="status" aria-label="Loading">
      <div className="mx-auto max-w-6xl animate-pulse">
        <div className="h-8 w-64 rounded-md bg-line/70" />
        <div className="mt-3 h-4 w-96 max-w-full rounded bg-line/50" />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-[14px] border border-line/70 bg-card" />
          <div className="h-28 rounded-[14px] border border-line/70 bg-card" />
          <div className="h-28 rounded-[14px] border border-line/70 bg-card" />
        </div>
        <div className="mt-6 h-64 rounded-[14px] border border-line/70 bg-card" />
      </div>
    </div>
  );
}

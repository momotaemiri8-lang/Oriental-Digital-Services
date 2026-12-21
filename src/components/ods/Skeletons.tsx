export function PageSkeleton() {
  return (
    <div
      className="mx-auto max-w-[1400px] animate-pulse px-5 py-16 sm:px-8 lg:px-12"
      aria-busy="true"
      aria-label="Loading content"
    >
      <div className="h-2.5 w-24 bg-[#2A2A2A]" />
      <div className="mt-5 h-12 w-2/3 bg-[#2A2A2A]" />
      <div className="mt-4 h-4 w-1/2 bg-[#2A2A2A]" />
      <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-48 border border-[#2A2A2A] bg-[#121212] p-6">
            <div className="h-2.5 w-20 bg-[#2A2A2A]" />
            <div className="mt-4 h-5 w-3/4 bg-[#2A2A2A]" />
            <div className="mt-4 h-3 w-full bg-[#2A2A2A]" />
            <div className="mt-2 h-3 w-5/6 bg-[#2A2A2A]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div
      className="grid animate-pulse gap-6 lg:grid-cols-12"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="space-y-2 lg:col-span-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 bg-[#2A2A2A]" />
        ))}
      </div>
      <div className="space-y-5 lg:col-span-9">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 border border-[#2A2A2A] bg-[#121212]" />
          ))}
        </div>
        <div className="h-64 border border-[#2A2A2A] bg-[#121212]" />
      </div>
    </div>
  );
}

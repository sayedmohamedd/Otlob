export default function Loading() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[1120px] bg-paper">
      <div className="border-b border-rule px-4 pb-3 pt-4 md:px-0">
        <div className="h-5 w-32 rounded-sm bg-rule" />
        <div className="mt-2 h-3 w-24 rounded-sm bg-rule" />
      </div>
      <div className="border-b border-rule px-4 py-3 md:px-0">
        <div className="h-4 w-40 rounded-sm bg-rule" />
      </div>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="border-b border-rule px-4 py-4 md:px-0">
          <div className="h-4 w-40 rounded-sm bg-rule" />
          <div className="mt-2 h-3 w-56 rounded-sm bg-rule" />
        </div>
      ))}
    </main>
  );
}

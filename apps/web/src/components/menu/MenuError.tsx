'use client';

import { useRouter } from 'next/navigation';

export function MenuError({ message, code }: { readonly message: string; readonly code: string }) {
  const router = useRouter();

  return (
    <main className="mx-auto flex min-h-dvh max-w-[430px] flex-col justify-center bg-paper px-6">
      <h1 className="text-title font-bold leading-tight">المنيو مش فاتح</h1>
      <p className="mt-2 text-body leading-[1.7] text-ink-2">{message}</p>
      <p className="nums mt-1 text-meta text-ink-3">{code}</p>
      <button
        type="button"
        onClick={() => router.refresh()}
        className="mt-6 h-12 w-full rounded-sm bg-brand text-body font-semibold text-paper"
      >
        جرّب تاني
      </button>
    </main>
  );
}

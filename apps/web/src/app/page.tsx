import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'اطلب · Otlob — الطلب من على الطاولة',
  description:
    'الضيف بيمسح الكود اللي على الطاولة، يطلب من موبايله، والتذكرة بتوصل للمطبخ على طول.',
};

const STEPS = [
  {
    number: '1',
    title: 'الكود على الطاولة',
    body: 'كل طاولة ليها كود خاص بيها. الضيف بيمسحه بكاميرا الموبايل، بيفتح منيو الفرع على طول من غير تطبيق ولا تسجيل.',
  },
  {
    number: '2',
    title: 'الضيف يطلب',
    body: 'بيختار الأطباق والإضافات والملاحظات، ويبعت الطلب. السعر بيتحسب من المنيو نفسه، والفاتورة بتتسجل على الطاولة.',
  },
  {
    number: '3',
    title: 'المطبخ يشوف التذكرة',
    body: 'التذكرة بتوصل على شاشة المحطة المسؤولة عن الأطباق دي، بعدد الطاولة ووقت الانتظار، وبتتحول للأسود لما تتأخر.',
  },
];

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-paper text-ink">
      <header className="border-b border-ring">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-5">
          <div className="flex items-baseline gap-3">
            <span className="text-[1.6rem] font-bold leading-none">اطلب</span>
            <span className="font-latin text-[0.9rem] font-medium tracking-wide text-ink-3">
              Otlob
            </span>
          </div>
          <nav className="flex items-center gap-5 text-[0.95rem]">
            <Link href="/kds" className="text-ink-2 hover:text-ink">
              شاشة المطبخ
            </Link>
            <Link
              href="/t/devtable12"
              className="rounded-md border border-ring px-4 py-2 font-medium text-ink hover:bg-card"
            >
              شوف المنيو
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto flex max-w-[1100px] flex-col gap-6 px-6 py-16 sm:py-24">
        <p className="w-fit rounded-pill bg-brand-100 px-4 py-1 text-[0.9rem] font-medium text-brand-700">
          نظام طلب للمطاعم · النسخة التجريبية
        </p>
        <h1 className="max-w-[820px] text-[2.2rem] font-bold leading-[1.25] sm:text-[3rem]">
          الطلب من على الطاولة، من غير ما حد يستنى.
        </h1>
        <p className="max-w-[680px] text-[1.15rem] leading-relaxed text-ink-2">
          الضيف بيمسح الكود اللي على الطاولة، يطلب من موبايله، والتذكرة بتوصل للمطبخ على طول. من غير
          تطبيق ينزّله، ومن غير جرسون ياخد الطلب.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            href="/t/devtable12"
            className="rounded-md bg-brand px-6 py-3 text-[1.05rem] font-semibold text-paper hover:bg-brand-700"
          >
            جرّب منيو طاولة
          </Link>
          <Link
            href="/kds"
            className="rounded-md border border-ring bg-card px-6 py-3 text-[1.05rem] font-semibold text-ink hover:border-rule-2"
          >
            افتح شاشة المطبخ
          </Link>
        </div>
      </section>

      <section className="border-t border-ring bg-card">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-14">
          <h2 className="text-[1.6rem] font-bold">إزاي بيشتغل</h2>
          <ol className="grid gap-5 sm:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.number} className="flex flex-col gap-3 rounded-md border border-ring bg-paper p-5">
                <span className="nums flex h-9 w-9 items-center justify-center rounded-pill bg-brand text-[0.95rem] font-bold text-paper">
                  {step.number}
                </span>
                <h3 className="text-[1.15rem] font-semibold">{step.title}</h3>
                <p className="text-[0.98rem] leading-relaxed text-ink-2">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-ring">
        <div className="mx-auto grid max-w-[1100px] gap-8 px-6 py-14 sm:grid-cols-[1.2fr_1fr] sm:items-center">
          <div className="flex flex-col gap-4">
            <h2 className="text-[1.6rem] font-bold">عندك مطعم؟</h2>
            <p className="text-[1.05rem] leading-relaxed text-ink-2">
              النظام بيتشغّل على منيو فرعك وطاولاته: بنظبط الأطباق والإضافات والأسعار، وبنطلع كود لكل
              طاولة، وشاشة لكل محطة في المطبخ. التشغيل في النسخة دي بيتم مع فريق التطوير.
            </p>
            <ul className="flex flex-col gap-2 text-[1rem] text-ink-2">
              <li>· منيو عربي بالأسعار شاملة الضريبة</li>
              <li>· تذكرة لكل محطة، ووقت مستهدف لكل صنف</li>
              <li>· شاشة مطبخ بتشتغل على أي تاب أو موبايل</li>
            </ul>
          </div>
          <div className="flex flex-col gap-3 rounded-md border border-ring bg-card p-6">
            <p className="text-[1rem] font-semibold">شوف الجزء اللي بيشوفه المطبخ</p>
            <p className="text-[0.95rem] leading-relaxed text-ink-2">
              شاشة المحطة بتعرض التذاكر الجديدة، ووقت كل تذكرة، وزر واحد لما الأكل يخلص.
            </p>
            <Link
              href="/kds"
              className="mt-1 rounded-md bg-black px-5 py-3 text-center text-[1rem] font-semibold text-paper"
            >
              افتح شاشة المطبخ
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-ring">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-2 px-6 py-8 text-[0.9rem] text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <span>اطلب · Otlob</span>
          <span>نسخة تجريبية — البيانات المعروضة بيانات تطوير.</span>
        </div>
      </footer>
    </main>
  );
}

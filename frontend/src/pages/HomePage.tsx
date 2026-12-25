import { Timeline } from '../components/Timeline.tsx'

export function HomePage() {
  return (
    <div className="home">
      <section className="intro">
        <h1 dir="ltr">
          16<span>chan</span>
        </h1>
        <p>موقع نقاش عربي مجهول. لا حسابات ولا أسماء ولا صور، فقط نص. اختر قسمًا من الأعلى وابدأ الكتابة.</p>
      </section>

      <section aria-labelledby="rules-title">
        <h2 id="rules-title">القواعد</h2>
        <ul className="rules">
          <li>يختفي الموضوع بعد 48 ساعة من آخر رد.</li>
          <li>الكتابة بالعربية فقط.</li>
          <li>يُفحص كل نص آليًا قبل نشره، ولا يُنشر المسيء منه.</li>
        </ul>
      </section>

      <section aria-labelledby="timeline-title">
        <h2 id="timeline-title">من أين جاءت الفكرة؟</h2>
        <Timeline />
        <p className="thanks">
          شكرًا على الإلهام: <bdi>2channel</bdi> و<bdi>4chan</bdi> و<bdi>8chan</bdi>.
          <br />
          وشكر خاص إلى <bdi className="moot">moot</bdi>، مؤسس <bdi>4chan</bdi>.
        </p>
      </section>
    </div>
  )
}

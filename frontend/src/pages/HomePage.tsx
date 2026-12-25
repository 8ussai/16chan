import { Timeline } from '../components/Timeline.tsx'
import { TopicList } from '../components/TopicList.tsx'

export function HomePage() {
  return (
    <div className="home">
      <section className="intro">
        <h1>اكتب ما تريد، دون أن يعرفك أحد</h1>
        <p>
          <bdi>16chan</bdi> موقع نقاش عربي مجهول. لا حسابات ولا أسماء ولا صور، فقط نص. اختر قسمًا وابدأ الكتابة.
        </p>
        <ul className="rules">
          <li>يختفي الموضوع بعد 48 ساعة من آخر رد.</li>
          <li>الكتابة بالعربية فقط.</li>
          <li>يُفحص كل نص آليًا قبل نشره، ولا يُنشر المسيء منه.</li>
        </ul>
      </section>

      <section aria-labelledby="topics-title">
        <h2 id="topics-title">الأقسام</h2>
        <TopicList />
      </section>

      <section aria-labelledby="timeline-title">
        <h2 id="timeline-title">من أين جاءت الفكرة؟</h2>
        <Timeline />
      </section>

      <section className="thanks" aria-labelledby="thanks-title">
        <h2 id="thanks-title">شكرًا على الإلهام</h2>
        <p>
          إلى <bdi>2chan</bdi> و<bdi>4chan</bdi> و<bdi>8chan</bdi>: شكرًا.
        </p>
      </section>
    </div>
  )
}

import { Logo } from '../components/Logo.tsx'
import { Timeline } from '../components/Timeline.tsx'
import { TopicBlocks } from '../components/TopicBlocks.tsx'

const MOOT_URL = 'https://ar.wikipedia.org/wiki/كريستوفر_بول'

export function HomePage() {
  return (
    <div className="home">
      <section className="intro">
        <Logo className="intro-logo" />
        <h1>
          16<span>تشان</span>
        </h1>
        <p>تكلم بحرية ودون اسم. لا حسابات ولا صور، فقط نص بالعربية.</p>
      </section>

      <section aria-labelledby="topics-title">
        <h2 id="topics-title">اختر قسمًا وابدأ</h2>
        <TopicBlocks />
      </section>

      <section aria-labelledby="rules-title">
        <h2 id="rules-title">القواعد</h2>
        <ul className="rules">
          <li className="glass">يختفي الموضوع بعد 48 ساعة من آخر رد.</li>
          <li className="glass">الكتابة بالعربية فقط.</li>
          <li className="glass">يُفحص كل نص آليًا قبل نشره، ولا يُنشر المسيء منه.</li>
        </ul>
      </section>

      <section aria-labelledby="timeline-title">
        <h2 id="timeline-title">من أين جاءت الفكرة؟</h2>
        <Timeline />
        <p className="thanks">
          شكرًا على الإلهام: <bdi>2channel</bdi> و<bdi>4chan</bdi> و<bdi>8chan</bdi>.
          <br />
          وشكر خاص إلى{' '}
          <a href={MOOT_URL} target="_blank" rel="noopener noreferrer" dir="ltr">
            moot
          </a>
          ، مؤسس <bdi>4chan</bdi>.
        </p>
      </section>
    </div>
  )
}

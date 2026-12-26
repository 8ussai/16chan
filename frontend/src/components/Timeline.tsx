type TimelineEvent = { year: string; name: string; url?: string; text: string }

// 2channel is now called 5ch.
const EVENTS: TimelineEvent[] = [
  { year: '1999', name: '2channel', url: 'https://5ch.io/', text: 'منتدى نصي ياباني يكتب فيه الجميع دون حساب.' },
  { year: '2003', name: '4chan', url: 'https://www.4chan.org/', text: 'نقل فكرة اللوحات اليابانية المجهولة إلى الإنجليزية.' },
  { year: '2013', name: '8chan', url: 'https://8ch.net/', text: 'أتاح لأي شخص أن ينشئ لوحته الخاصة.' },
  { year: '2026', name: '16تشان', text: 'مجهول ونصي مثل البدايات، لكن بالعربية فقط.' },
]

export function Timeline() {
  return (
    <ol className="timeline">
      {EVENTS.map((event) => (
        <li key={event.name} className="glass">
          <time dateTime={event.year}>{event.year}</time>
          <h3>
            {event.url ? (
              <a href={event.url} target="_blank" rel="noopener noreferrer" dir="ltr">
                {event.name}
              </a>
            ) : (
              <bdi>{event.name}</bdi>
            )}
          </h3>
          <p>{event.text}</p>
        </li>
      ))}
    </ol>
  )
}

const EVENTS = [
  { year: '1999', name: '2channel', text: 'منتدى نصي ياباني يكتب فيه الجميع دون حساب.' },
  { year: '2001', name: '2chan', text: 'لوحة صور يابانية تُعرف أيضًا باسم Futaba Channel.' },
  { year: '2003', name: '4chan', text: 'نقل فكرة 2chan إلى الإنترنت الناطق بالإنجليزية.' },
  { year: '2013', name: '8chan', text: 'أتاح لأي شخص أن ينشئ لوحته الخاصة.' },
  { year: '2026', name: '16chan', text: 'مجهول ونصي مثل البدايات، لكن بالعربية فقط.' },
]

export function Timeline() {
  return (
    <ol className="timeline">
      {EVENTS.map((event) => (
        <li key={event.name}>
          <time dateTime={event.year}>{event.year}</time>
          <h3>
            <bdi>{event.name}</bdi>
          </h3>
          <p>{event.text}</p>
        </li>
      ))}
    </ol>
  )
}

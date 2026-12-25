const YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="footer">
      <p>
        © {YEAR} <bdi>16chan</bdi>. جميع الحقوق محفوظة.
      </p>
    </footer>
  )
}

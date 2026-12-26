/** The clouds and hills behind every page. */
export function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <Cloud className="cloud cloud-1" />
      <Cloud className="cloud cloud-2" />
      <Cloud className="cloud cloud-3" />
      <svg className="hills" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice">
        <path className="hill-back" d="M0 220V150C90 60 210 60 300 150C360 90 450 90 510 150C620 20 780 20 890 150C960 80 1080 70 1200 160V220Z" />
        <path className="hill-front" d="M0 220V190C120 120 260 130 380 195C520 130 640 140 740 195C880 110 1060 120 1200 200V220Z" />
      </svg>
    </div>
  )
}

function Cloud({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 16 8" shapeRendering="crispEdges">
      <path d="M5 1h4v1h2v1h2v1h2v1h1v2h-1v1H1V7H0V5h1V4h2V2h2z" />
    </svg>
  )
}

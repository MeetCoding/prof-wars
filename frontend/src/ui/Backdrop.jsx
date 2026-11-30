// The real stage behind every menu: sky, drifting clouds, hills, far campus, trees and the Thomason lawn.
const LAYERS = ['sky', 'clouds', 'hills', 'far', 'trees', 'play', 'front']

export default function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      {LAYERS.map((l) => <div key={l} className={`bd-${l}`} />)}
    </div>
  )
}

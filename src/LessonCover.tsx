const amplitudes = [23, 42, 68, 100, 86, 48, 30, 60, 88, 52, 32, 42, 64, 81, 56, 29, 49, 71, 58, 39, 22]

/** Original cover illustration. All example content is fictional. */
export function LessonCover() {
  return <div className="lesson-cover" aria-hidden="true">
    <div className="cover-planet" />
    <div className="cover-orbit cover-orbit-back" />
    <div className="cover-sheet-shadow" />
    <div className="cover-sheet">
      <div className="cover-byline"><span>iStudy</span><span>Listening</span></div>
      <p className="cover-heading" lang="en">Listen for<br/><em>the detail.</em></p>
      <div className="cover-audio"><span className="cover-headphones">♫</span>{amplitudes.map((height, position) => <i key={position} style={{ height: height + '%' }} />)}</div>
      <div className="cover-rule"/><div className="cover-rule short"/>
    </div>
    <div className="cover-orbit cover-orbit-front" />
  </div>
}

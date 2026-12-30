/** Tujuh aspek kali empat skor: 28 kotak yang menjadi pembilang kelayakan. */
export function ScoreGrid({
  scores,
  isHazard,
  className = "h-14 w-28",
}: {
  scores: readonly number[];
  isHazard: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={`grid shrink-0 grid-cols-7 gap-1 ${className}`}>
      {scores.map((score, i) => (
        <div key={i} className="grid grid-rows-4 gap-1">
          {[4, 3, 2, 1].map((level) => (
            <span
              key={`${level}-${score >= level}`}
              className={`rounded-[2px] transition-colors duration-200 motion-reduce:transition-none ${
                score < level ? "bg-line" : `tanda ${isHazard ? "bg-amber" : "bg-emerald"}`
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

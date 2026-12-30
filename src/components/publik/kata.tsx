import type { CSSProperties } from "react";

/** Judul yang muncul kata demi kata dari balik garisnya. Pembaca layar tetap membaca satu kalimat utuh. */
export function Words({ children }: { children: string }) {
  return children.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span className="kata" style={{ "--i": i } as CSSProperties}>
        <span>{word}</span>
      </span>
    </span>
  ));
}

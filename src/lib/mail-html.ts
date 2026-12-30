const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ENTITIES[char]);

/** Alamat yang berdiri sendiri menjadi tombol, sisanya tautan biasa. Semua teks di-escape dulu. */
function paragraph(raw: string): string {
  const text = raw.trim();
  if (/^https?:\/\/\S+$/.test(text)) {
    const url = escape(text);
    return `<p style="margin:0 0 20px"><a href="${url}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0f6e56;color:#ffffff;font-weight:600;text-decoration:none">Buka tautan</a></p><p style="margin:0 0 20px;font-size:13px;color:#5f5e5a;word-break:break-all">${url}</p>`;
  }
  const body = escape(text)
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:#0f6e56">${url}</a>`)
    .replace(/\n/g, "<br>");
  return `<p style="margin:0 0 20px">${body}</p>`;
}

/** Bentuk HTML sederhana dari surat teks, terbaca di semua aplikasi email. */
export function mailHtml({ subject, text }: { subject: string; text: string }): string {
  const body = text
    .split(/\n{2,}/)
    .filter((part) => part.trim())
    .map(paragraph)
    .join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head><body style="margin:0;background:#f7f6f2"><div style="max-width:560px;margin:0 auto;padding:32px 24px;font:16px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1b1b1f"><p style="margin:0 0 28px;font-weight:700">Permata</p>${body}</div></body></html>`;
}

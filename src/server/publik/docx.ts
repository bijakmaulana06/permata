import { createZip } from "./zip";

/** Pembuat .docx kecil: judul, paragraf, daftar, dan tabel. Cukup untuk templat isian. */
export type DocxBlock =
  | { type: "h1" | "h2" | "p" | "note"; text: string }
  | { type: "list"; items: readonly string[] }
  /** `widths` dalam persen lebar halaman. Baris pertama menjadi kepala tabel. */
  | { type: "table"; widths: readonly number[]; rows: readonly (readonly string[])[]; minHeight?: number };

export interface DocxInput {
  title: string;
  /** Tampil di kepala setiap halaman. */
  header: string;
  landscape?: boolean;
  blocks: readonly DocxBlock[];
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** Lebar A4 dikurangi tepi, dalam twip. */
const CONTENT_WIDTH = { portrait: 9638, landscape: 14570 };

export const escapeXml = (text: string) =>
  text
    // Karakter kendali tidak sah di XML 1.0.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const run = (text: string, bold = false) =>
  text
    .split("\n")
    .map(
      (line, i) =>
        `<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}${i > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`,
    )
    .join("");

const paragraph = (text: string, style?: string, bold = false) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${run(text, bold)}</w:p>`;

function table(block: Extract<DocxBlock, { type: "table" }>, width: number): string {
  const widths = block.widths.map((percent) => Math.round((percent / 100) * width));
  const rows = block.rows.map((cells, r) => {
    const head = r === 0;
    const height = !head && block.minHeight ? `<w:trHeight w:val="${block.minHeight}"/>` : "";
    const properties = `<w:trPr><w:cantSplit/>${height}${head ? "<w:tblHeader/>" : ""}</w:trPr>`;
    const body = cells
      .map(
        (cell, c) =>
          `<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E9EFEB"/>' : ""}</w:tcPr>${paragraph(cell, "Sel", head)}</w:tc>`,
      )
      .join("");
    return `<w:tr>${properties}${body}</w:tr>`;
  });
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="8A867D"/>`)
    .join("");
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>${paragraph("")}`
  );
}

const STYLES = `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="160"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0F6E56"/><w:sz w:val="27"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Catatan"><w:name w:val="Catatan"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="51555E"/><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Sel"><w:name w:val="Sel"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Butir"><w:name w:val="Butir"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style></w:styles>`;

const NUMBERING = `${XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="400" w:hanging="260"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006";

export function createDocx({ title, header, landscape = false, blocks }: DocxInput, modifiedAt?: Date): Buffer {
  const width = landscape ? CONTENT_WIDTH.landscape : CONTENT_WIDTH.portrait;
  const body = blocks
    .map((block) => {
      switch (block.type) {
        case "h1":
          return paragraph(block.text, "Heading1");
        case "h2":
          return paragraph(block.text, "Heading2");
        case "p":
          return paragraph(block.text);
        case "note":
          return paragraph(block.text, "Catatan");
        case "list":
          return block.items.map((item) => paragraph(item, "Butir")).join("");
        case "table":
          return table(block, width);
      }
    })
    .join("");
  const page = landscape ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' : '<w:pgSz w:w="11906" w:h="16838"/>';
  const section = `<w:sectPr><w:headerReference w:type="default" r:id="rId3"/>${page}<w:pgMar w:top="1300" w:right="1134" w:bottom="1134" w:left="1134" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr>`;

  return createZip(
    [
      {
        name: "[Content_Types].xml",
        data: `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TYPE}.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="${TYPE}.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      },
      {
        name: "_rels/.rels",
        data: `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      },
      {
        name: "docProps/core.xml",
        data: `${XML}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title><dc:language>id-ID</dc:language></cp:coreProperties>`,
      },
      {
        name: "word/_rels/document.xml.rels",
        data: `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${REL}/header" Target="header1.xml"/></Relationships>`,
      },
      { name: "word/styles.xml", data: STYLES },
      { name: "word/numbering.xml", data: NUMBERING },
      { name: "word/header1.xml", data: `${XML}<w:hdr ${W}>${paragraph(header, "Catatan")}</w:hdr>` },
      {
        name: "word/document.xml",
        data: `${XML}<w:document ${W} xmlns:r="${REL}"><w:body>${body}${section}</w:body></w:document>`,
      },
    ],
    modifiedAt,
  );
}

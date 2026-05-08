/**
 * Resume PDF 1.4 generator — matches the ATS-friendly blue professional template.
 *
 * Features:
 *  - Name: large, bold, blue, centered
 *  - Headline: centered, pipe-separated tagline
 *  - Contact row: centered
 *  - Section headers: bold, ALL-CAPS, blue with full-width blue underline
 *  - Company/title row: bold left + italic date right
 *  - Company description: italic below title
 *  - Bullet points with • character
 *  - Fonts: Helvetica (F1), Helvetica-Bold (F2), Helvetica-Oblique (F3)
 *
 * Exported: generateResumePDF(resumeData, personal) → base64 string
 */

// ── Helvetica AFM char widths (per 1000 units) ────────────────────────────────
const HV = {
  ' ':278,'!':278,'"':355,'#':556,'$':556,'%':889,'&':667,"'":222,
  '(':333,')':333,'*':389,'+':584,',':278,'-':333,'.':278,'/':278,
  '0':556,'1':556,'2':556,'3':556,'4':556,'5':556,'6':556,'7':556,
  '8':556,'9':556,':':278,';':278,'<':584,'=':584,'>':584,'?':556,
  '@':1015,'A':667,'B':667,'C':722,'D':722,'E':667,'F':611,'G':778,
  'H':722,'I':278,'J':500,'K':667,'L':556,'M':833,'N':722,'O':778,
  'P':667,'Q':778,'R':722,'S':667,'T':611,'U':722,'V':667,'W':944,
  'X':667,'Y':667,'Z':611,'[':278,'\\':278,']':278,'^':469,'_':556,
  '`':222,'a':556,'b':556,'c':500,'d':556,'e':556,'f':278,'g':556,
  'h':556,'i':222,'j':222,'k':500,'l':222,'m':833,'n':556,'o':556,
  'p':556,'q':556,'r':333,'s':500,'t':278,'u':556,'v':500,'w':722,
  'x':500,'y':500,'z':444,'{':334,'|':260,'}':334,'~':584,
};

function cw(ch) { return (HV[ch] ?? 556) / 1000; }

function measureText(str, size) {
  let w = 0;
  for (const ch of String(str)) w += cw(ch) * size;
  return w;
}

// ── Unicode → WinAnsiEncoding mapping for common chars ────────────────────────
function prepareText(str) {
  return String(str)
    .replace(/•/g, '\x95')   // • bullet
    .replace(/–/g, '\x96')   // – en-dash
    .replace(/—/g, '\x97')   // — em-dash
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/é/g, '\xe9').replace(/è/g, '\xe8')
    .replace(/ê/g, '\xea').replace(/ë/g, '\xeb')
    .replace(/à/g, '\xe0').replace(/â/g, '\xe2')
    .replace(/ô/g, '\xf4').replace(/û/g, '\xfb')
    .replace(/ù/g, '\xf9').replace(/ü/g, '\xfc')
    .replace(/ç/g, '\xe7').replace(/î/g, '\xee')
    .replace(/ï/g, '\xef').replace(/æ/g, '\xe6')
    .replace(/ø/g, '\xf8').replace(/å/g, '\xe5')
    .replace(/ñ/g, '\xf1');
}

function escapePDF(str) {
  let out = '';
  for (const ch of String(str)) {
    const code = ch.charCodeAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else if (code >= 32 && code <= 126) out += ch;
    else if (code < 256) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += '?';
  }
  return out;
}

function pdfStr(str) { return escapePDF(prepareText(str)); }

// ── Page constants ────────────────────────────────────────────────────────────
const PW = 612, PH = 792;
const ML = 54, MR = 54, MT = 48, MB = 48;
const CW = PW - ML - MR; // 504 pt content width

// Blue: ~#2F5496 (corporate navy-blue matching the template)
const BLUE   = '0.184 0.329 0.588';
const BLACK  = '0 0 0';
const DGRAY  = '0.25 0.25 0.25';  // dark gray for company descriptions

// Font IDs
const F_REG  = 'F1'; // Helvetica
const F_BOLD = 'F2'; // Helvetica-Bold
const F_ITAL = 'F3'; // Helvetica-Oblique

// Font sizes
const SZ = {
  name: 24,
  headline: 10.5,
  contact: 9,
  secHead: 11,
  body: 10,
  desc: 9.5,
  bullet: 10,
  pub: 9.5,
};

// Line heights (distance to advance y after rendering)
const LH = {
  name: 29,
  headline: 14,
  contact: 13,
  hRule: 10,
  secHead: 18,
  body: 13.5,
  desc: 13,
  bullet: 13.5,
  secGap: 12,
  entryGap: 6,
};

// ── Layout engine ─────────────────────────────────────────────────────────────

function buildResumePages(resumeData, personal) {
  const pages = [];
  let ops = [];
  let y = PH - MT;

  function newPage() {
    pages.push(ops.join('\n'));
    ops = [];
    y = PH - MT;
    // Reset color state on new page
    ops.push(`${BLACK} rg ${BLACK} RG`);
  }

  function ensureSpace(needed) {
    if (y - needed < MB) newPage();
  }

  // ── Primitive ops ──────────────────────────────────────────────────────────

  function txt(x, yy, str, size, font) {
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfStr(str)}) Tj ET`);
  }

  function txtCentered(yy, str, size, font) {
    const w = measureText(prepareText(str), size);
    const x = (PW - w) / 2;
    txt(x, yy, str, size, font);
  }

  function txtRight(yy, str, size, font) {
    const w = measureText(prepareText(str), size);
    txt(PW - MR - w, yy, str, size, font);
  }

  function hline(yy, color, lw) {
    ops.push(`${color} RG ${lw ?? 0.5} w ${ML.toFixed(2)} ${yy.toFixed(2)} m ${(PW - MR).toFixed(2)} ${yy.toFixed(2)} l S`);
    ops.push(`${BLACK} RG`);
  }

  function setFill(color) { ops.push(`${color} rg`); }

  // ── Wrapped body lines ─────────────────────────────────────────────────────

  function wrapText(str, maxW, size) {
    const words = prepareText(str).split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (measureText(cand, size) <= maxW) { cur = cand; }
      else {
        if (cur) lines.push(cur);
        cur = measureText(w, size) > maxW ? w : w;
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function bodyWrapped(str, indent, size, font) {
    const maxW = CW - (indent || 0);
    const lines = wrapText(str, maxW, size ?? SZ.body);
    lines.forEach((line) => {
      ensureSpace(LH.body);
      txt(ML + (indent || 0), y, line, size ?? SZ.body, font ?? F_REG);
      y -= LH.body;
    });
  }

  // ── Section header ─────────────────────────────────────────────────────────
  function sectionHeader(title) {
    ensureSpace(LH.secGap + LH.secHead + 4);
    y -= LH.secGap;

    setFill(BLUE);
    txt(ML, y, title.toUpperCase(), SZ.secHead, F_BOLD);
    setFill(BLACK);

    // Blue underline just below baseline
    hline(y - 2, BLUE, 0.6);
    y -= LH.secHead + 2;
  }

  // ── Bullet line ────────────────────────────────────────────────────────────
  const BULLET = '\x95  '; // WinAnsi bullet + two spaces
  const bulletIndent = measureText(BULLET, SZ.bullet);

  function bulletLine(str) {
    const lines = wrapText(str, CW - bulletIndent - 2, SZ.bullet);
    lines.forEach((line, i) => {
      ensureSpace(LH.bullet);
      if (i === 0) {
        txt(ML, y, BULLET + line, SZ.bullet, F_REG);
      } else {
        txt(ML + bulletIndent + 2, y, line, SZ.bullet, F_REG);
      }
      y -= LH.bullet;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  HEADER
  // ══════════════════════════════════════════════════════════════════════════

  // Initial color state
  ops.push(`${BLACK} rg ${BLACK} RG`);

  const fullName = `${personal.firstName || ''} ${personal.lastName || ''}`.trim().toUpperCase();

  // Name — large, blue, centered
  setFill(BLUE);
  txtCentered(y, fullName, SZ.name, F_BOLD);
  setFill(BLACK);
  y -= LH.name;

  // Headline / professional tagline
  const headline = resumeData.headline || personal.headline || '';
  if (headline) {
    txtCentered(y, headline, SZ.headline, F_REG);
    y -= LH.headline;
  }

  // Contact row — centered, pipe-separated
  const contactParts = [];
  if (personal.email)    contactParts.push(personal.email);
  if (personal.phone)    contactParts.push(personal.phone);
  if (personal.location) contactParts.push(personal.location);
  if (personal.linkedin) contactParts.push(personal.linkedin);
  if (personal.github)   contactParts.push(personal.github);
  if (personal.website)  contactParts.push(personal.website);

  if (contactParts.length) {
    const sep = '  |  ';
    const contactLine = contactParts.join(sep);
    // Split into two rows if too wide
    if (measureText(contactLine, SZ.contact) > CW) {
      const half = Math.ceil(contactParts.length / 2);
      txtCentered(y, contactParts.slice(0, half).join(sep), SZ.contact, F_REG);
      y -= LH.contact;
      txtCentered(y, contactParts.slice(half).join(sep), SZ.contact, F_REG);
    } else {
      txtCentered(y, contactLine, SZ.contact, F_REG);
    }
    y -= LH.contact;
  }

  // Header divider
  y -= 4;
  hline(y, BLACK, 0.8);
  y -= LH.hRule;

  // ══════════════════════════════════════════════════════════════════════════
  //  PROFESSIONAL SUMMARY
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.summary) {
    sectionHeader('Professional Summary');
    bodyWrapped(resumeData.summary, 0, SZ.body, F_REG);
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  CORE SKILLS
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.skills) {
    sectionHeader('Core Skills');

    if (Array.isArray(resumeData.skills)) {
      // Flat array → comma-separated wrapped
      bodyWrapped(resumeData.skills.join('  •  '), 0, SZ.body, F_REG);
    } else {
      // Categorized object
      Object.entries(resumeData.skills).forEach(([cat, items]) => {
        if (!items?.length) return;
        const catLabel = cat + ':  ';
        const catW = measureText(catLabel, SZ.body);
        const valLine = items.join(', ');
        // Print category in bold, value in regular on same line (first line)
        const lines = wrapText(valLine, CW - catW, SZ.body);
        lines.forEach((line, i) => {
          ensureSpace(LH.body);
          if (i === 0) {
            txt(ML, y, catLabel, SZ.body, F_BOLD);
            txt(ML + catW, y, line, SZ.body, F_REG);
          } else {
            txt(ML + catW, y, line, SZ.body, F_REG);
          }
          y -= LH.body;
        });
      });
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  WORK EXPERIENCE
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.experience?.length) {
    sectionHeader('Work Experience');

    resumeData.experience.forEach((exp) => {
      ensureSpace(LH.body * 3);

      // Line 1: "Title | Company — Type" (bold left) + "dates" (italic right)
      const leftText = [exp.title, exp.company && (exp.type ? `${exp.company} \x97 ${exp.type}` : exp.company)]
        .filter(Boolean).join('  |  ');
      const dateText = exp.dates || '';

      txt(ML, y, leftText, SZ.body, F_BOLD);
      if (dateText) {
        setFill(DGRAY);
        txtRight(y, dateText, SZ.body, F_ITAL);
        setFill(BLACK);
      }
      y -= LH.body;

      // Line 2: company description (italic, dark gray)
      if (exp.description) {
        setFill(DGRAY);
        const descLines = wrapText(exp.description, CW, SZ.desc);
        descLines.forEach((line) => {
          ensureSpace(LH.desc);
          txt(ML, y, line, SZ.desc, F_ITAL);
          y -= LH.desc;
        });
        setFill(BLACK);
      }

      // Location (optional, italic right on the description line — skip if already in dates)
      // Bullets
      y -= 2;
      (exp.bullets || []).forEach(bulletLine);
      y -= LH.entryGap;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PROJECTS
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.projects?.length) {
    sectionHeader('Projects');

    resumeData.projects.forEach((proj) => {
      ensureSpace(LH.body * 2);
      const titleParts = [proj.name || proj.title];
      if (proj.url) titleParts.push(proj.url);
      txt(ML, y, titleParts.join('  –  '), SZ.body, F_BOLD);
      y -= LH.body;

      if (proj.description) {
        setFill(DGRAY);
        const lines = wrapText(proj.description, CW, SZ.desc);
        lines.forEach((line) => {
          ensureSpace(LH.desc);
          txt(ML, y, line, SZ.desc, F_ITAL);
          y -= LH.desc;
        });
        setFill(BLACK);
      }

      (proj.bullets || []).forEach(bulletLine);
      y -= LH.entryGap;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  EDUCATION
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.education?.length) {
    sectionHeader('Education');

    resumeData.education.forEach((edu) => {
      ensureSpace(LH.body * 2);
      txt(ML, y, edu.degree || edu.school, SZ.body, F_BOLD);

      const parts = [edu.school !== edu.degree && edu.school, edu.dates].filter(Boolean).join('  |  ');
      if (parts) {
        setFill(DGRAY);
        txtRight(y, parts, SZ.body, F_ITAL);
        setFill(BLACK);
      }
      y -= LH.body;
      if (edu.notes) {
        bodyWrapped(edu.notes, 0, SZ.desc, F_REG);
      }
      y -= LH.entryGap;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  CERTIFICATIONS
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.certifications?.length) {
    sectionHeader('Certifications');

    resumeData.certifications.forEach((cert) => {
      ensureSpace(LH.body);
      const name = cert.name || cert;
      const meta = [cert.issuer, cert.year].filter(Boolean).join('  |  ');
      txt(ML, y, name, SZ.body, F_BOLD);
      if (meta) {
        setFill(DGRAY);
        txtRight(y, meta, SZ.body, F_ITAL);
        setFill(BLACK);
      }
      y -= LH.body;
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PUBLICATIONS
  // ══════════════════════════════════════════════════════════════════════════
  if (resumeData.publications?.length) {
    sectionHeader('Publications');
    resumeData.publications.forEach((pub) => {
      bulletLine(pub);
    });
  }

  // Flush last page
  if (ops.length) pages.push(ops.join('\n'));
  return pages;
}

// ── PDF Serializer ────────────────────────────────────────────────────────────
// Object ID scheme:
//  1 = Catalog   2 = Pages
//  3 = F1 (Helvetica)   4 = F2 (Helvetica-Bold)   5 = F3 (Helvetica-Oblique)
//  6 + 2i = content stream for page i
//  7 + 2i = page dict for page i
//  totalObjs = 5 + n*2

function serializePDF(pageStreams) {
  const n = pageStreams.length;
  const streamId = (i) => 6 + i * 2;
  const dictId   = (i) => 7 + i * 2;
  const totalObjs = 5 + n * 2;

  let out = '';
  const offsets = new Array(totalObjs + 1).fill(0);

  function writeObj(id, body) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${body}\nendobj\n`;
  }

  function writeStream(id, content) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`;
  }

  out += '%PDF-1.4\n';

  // Font objects
  writeObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  writeObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  writeObj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');

  // Page streams + dicts
  const fontRes = '/Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>';
  pageStreams.forEach((stream, i) => {
    writeStream(streamId(i), stream);
    writeObj(
      dictId(i),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] ` +
        `/Contents ${streamId(i)} 0 R /Resources << ${fontRes} >> >>`
    );
  });

  // Pages collection
  const kids = Array.from({ length: n }, (_, i) => `${dictId(i)} 0 R`).join(' ');
  writeObj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);

  // Catalog
  writeObj(1, '<< /Type /Catalog /Pages 2 0 R >>');

  // xref — each entry is exactly 20 bytes: OOOOOOOOOO GGGGG n<sp><lf>
  const xrefPos = out.length;
  out += `xref\n0 ${totalObjs + 1}\n`;
  out += '0000000000 65535 f \n';
  for (let id = 1; id <= totalObjs; id++) {
    out += `${offsets[id].toString().padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\n`;
  out += `startxref\n${xrefPos}\n%%EOF`;

  return out;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * generateResumePDF(resumeData, personal) → base64-encoded PDF string
 *
 * resumeData: { headline, summary, skills, experience[], projects[], education[], publications[] }
 * personal:   { firstName, lastName, email, phone, location, linkedin, github, website }
 */
export function generateResumePDF(resumeData, personal) {
  const pages = buildResumePages(resumeData, personal);
  return btoa(serializePDF(pages));
}

/**
 * generateCoverLetterPDF(letterText, personal) → base64-encoded PDF string
 *
 * letterText: plain text cover letter body (paragraphs separated by \n\n)
 * personal:   { firstName, lastName, email, phone, location, linkedin }
 */
export function generateCoverLetterPDF(letterText, personal) {
  const pages = buildCoverLetterPages(letterText, personal);
  return btoa(serializePDF(pages));
}

function buildCoverLetterPages(letterText, personal) {
  const pages = [];
  let ops = [];
  let y = PH - MT;

  function newPage() {
    pages.push(ops.join('\n'));
    ops = [];
    y = PH - MT;
    ops.push(`${BLACK} rg ${BLACK} RG`);
  }

  function ensureSpace(needed) {
    if (y - needed < MB) newPage();
  }

  function wrapText(str, maxW, size) {
    const words = prepareText(str).split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (measureText(cand, size) <= maxW) { cur = cand; }
      else { if (cur) lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function bodyWrapped(str, size, font) {
    const lines = wrapText(str, CW, size);
    lines.forEach((line) => {
      ensureSpace(LH.body);
      ops.push(`BT /${font} ${size} Tf ${ML.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(line)}) Tj ET`);
      y -= LH.body;
    });
  }

  ops.push(`${BLACK} rg ${BLACK} RG`);

  // ── Header: Name ────────────────────────────────────────────────────────
  const fullName = `${personal.firstName || ''} ${personal.lastName || ''}`.trim().toUpperCase();
  const nameW = measureText(fullName, SZ.name);
  ops.push(`${BLUE} rg`);
  ops.push(`BT /${F_BOLD} ${SZ.name} Tf ${((PW - nameW) / 2).toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(fullName)}) Tj ET`);
  ops.push(`${BLACK} rg`);
  y -= LH.name;

  // Contact row
  const contactParts = [];
  if (personal.email)    contactParts.push(personal.email);
  if (personal.phone)    contactParts.push(personal.phone);
  if (personal.location) contactParts.push(personal.location);
  if (personal.linkedin) contactParts.push(personal.linkedin);

  if (contactParts.length) {
    const contactLine = contactParts.join('  |  ');
    const cw2 = measureText(contactLine, SZ.contact);
    ops.push(`BT /${F_REG} ${SZ.contact} Tf ${((PW - cw2) / 2).toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(contactLine)}) Tj ET`);
    y -= LH.contact;
  }

  y -= 6;
  ops.push(`${BLACK} RG 0.6 w ${ML.toFixed(2)} ${y.toFixed(2)} m ${(PW - MR).toFixed(2)} ${y.toFixed(2)} l S`);
  y -= 14;

  // ── Date ────────────────────────────────────────────────────────────────
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  ops.push(`BT /${F_REG} ${SZ.body} Tf ${ML.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(today)}) Tj ET`);
  y -= LH.body * 2;

  // ── Letter body ─────────────────────────────────────────────────────────
  const paragraphs = letterText.trim().split(/\n{2,}/);
  paragraphs.forEach((para) => {
    const trimmed = para.trim();
    if (!trimmed) return;
    bodyWrapped(trimmed, SZ.body, F_REG);
    y -= LH.body; // extra gap between paragraphs
  });

  y -= LH.body;
  // Closing
  ops.push(`BT /${F_REG} ${SZ.body} Tf ${ML.toFixed(2)} ${y.toFixed(2)} Td (Sincerely,) Tj ET`);
  y -= LH.body * 2.5;
  const sigName = `${personal.firstName || ''} ${personal.lastName || ''}`.trim();
  ops.push(`BT /${F_BOLD} ${SZ.body} Tf ${ML.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(sigName)}) Tj ET`);

  if (ops.length) pages.push(ops.join('\n'));
  return pages;
}

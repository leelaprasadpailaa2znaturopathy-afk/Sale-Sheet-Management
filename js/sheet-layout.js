/* The printed sale sheet. One layout (in millimetres, A4 portrait) is shared by the
   on-screen preview, browser print and the PDF, so all three match. */
(function () {
  const PAGE_W = 210, PAGE_H = 297, M = 8, FULL = PAGE_W - 2 * M, BOTTOM = 289, GAP = 2.5, PT = 0.3528;
  const TABLE_TOP_1 = 91.5, TABLE_TOP_N = 8;
  const HALF = (FULL - GAP) / 2;
  const COLS = [8, 37.35, 14.5, 14.5, 7.4, 14];      // S.No, Name, Weight, Price, Qty, Qty
  /* Rows per column. NORMAL matches the paper sheet; MAX is the tightest that stays readable. */
  const NORMAL = { first: 35, rest: 54 }, MAX = { first: 46, rest: 62 }, TINY = 88;
  const FIELDS = [["date", "Date"], ["customer", "Customer Name"], ["room", "Room Number"], ["mobile", "Mobile Number"],
                  ["email", "Email"], ["discharge", "Date of Discharge"], ["salesPerson", "Sales Person"]];

  const priceText = n => (Number.isInteger(n) ? String(n) : n.toFixed(2)) + "rs";

  /* Fill left column, then right, then the next page. A category title never ends a column. */
  function flow(rows, first, rest) {
    const columns = [[]];
    const cap = () => (columns.length <= 2 ? first : rest);
    const push = line => { if (columns.at(-1).length >= cap()) columns.push([]); columns.at(-1).push(line); };
    let category = null;
    rows.forEach(r => {
      if (r.categoryId !== category) {
        category = r.categoryId;
        if (columns.at(-1).length >= cap() - 1) columns.push([]);
        push({ band: r.category });
      }
      push({ row: r });
    });
    return columns;
  }

  /* fit: "auto" (1 page if readable, else front and back) or "one" (always try one page). */
  function paginate(rows, fit) {
    const oneLimit = fit === "one" ? TINY : MAX.first;
    for (let c = NORMAL.first; c <= oneLimit; c++) {
      const columns = flow(rows, c, c);
      if (columns.length <= 2) return { columns, first: c, rest: c };
    }
    const tries = [];
    for (let c = NORMAL.rest; c <= MAX.rest; c++) tries.push([NORMAL.first, c]);
    for (let c = NORMAL.first + 1; c <= MAX.first; c++) tries.push([c, MAX.rest]);
    for (const [first, rest] of tries) {
      const columns = flow(rows, first, rest);
      if (columns.length <= 4) return { columns, first, rest };
    }
    return { columns: flow(rows, NORMAL.first, NORMAL.rest), first: NORMAL.first, rest: NORMAL.rest };
  }

  /* measure(text, sizePt, bold) -> width in mm */
  function build(sheet, measure) {
    const { columns, first, rest } = paginate(sheet.rows, sheet.fit);
    const pages = [];
    let items;
    const rect = (x, y, w, h, fill, stroke, lw = 0.25, r = 0) => items.push({ t: "rect", x, y, w, h, fill, stroke, lw, r });
    const line = (x1, y1, x2, y2, lw = 0.2) => items.push({ t: "line", x1, y1, x2, y2, lw, color: "--brand-evergreen" });
    const image = (asset, x, y, w, h) => items.push({ t: "image", asset, x, y, w, h });
    /* Text vertically centred on cy, shrunk to fit maxW */
    const text = (str, x, cy, size, maxW, { bold = false, align = "left", color = "--text-primary" } = {}) => {
      str = String(str ?? "");
      if (!str) return;
      const width = measure(str, size, bold);
      if (width > maxW) size = size * maxW / width;
      items.push({ t: "text", text: str, x, y: cy + size * PT * 0.35, size, bold, align, color, width: Math.min(width, maxW) });
    };

    function header() {
      const y = M, h = 40, side = 41, mid = FULL - 2 * side, cx = PAGE_W / 2;
      rect(M, y, FULL, h, null, "--brand-evergreen", 0.5);
      line(M + side, y, M + side, y + h, 0.35);
      line(M + FULL - side, y, M + FULL - side, y + h, 0.35);
      [["qrPlay", M, "TGH Play Store"], ["qrReview", M + FULL - side, "TGH Google Review"]].forEach(([asset, x, label]) => {
        rect(x + 5.5, y + 2, 30, 30, null, "--brand-palm-leaf", 0.8, 3);
        image(asset, x + 7, y + 3.5, 27, 27);
        text(label, x + side / 2, y + 36, 11, side - 3, { align: "center", bold: true });
      });
      const logoKey = SHEET_ASSETS[sheet.logo] ? sheet.logo : "logo";
      const a = SHEET_ASSETS[logoKey], lh = 23.5, lw = Math.min(mid - 4, lh * a.w / a.h);
      image(logoKey, cx - lw / 2, y + 1.2, lw, lh);
      line(M + side, y + 26, M + side + mid, y + 26, 0.35);
      line(M + side, y + 33.2, M + side + mid, y + 33.2, 0.35);
      text("Website : " + sheet.website, cx, y + 29.6, 14, mid - 4, { align: "center" });
      text("Our Contact Numbers  : " + sheet.contacts, cx, y + 36.6, 10.5, mid - 4, { align: "center", bold: true });
    }

    function customer() {
      const y = 50, h = 5.6;
      rect(M, y, FULL, h * FIELDS.length, null, "--brand-evergreen", 0.5);
      FIELDS.forEach(([key, label], i) => {
        const top = y + i * h, str = label + " :";
        if (i) line(M, top, M + FULL, top);
        text(str, M + 1.5, top + h / 2, 10.5, 60, { bold: true });
        text(sheet.fields?.[key], M + 3.5 + measure(str, 10.5, true), top + h / 2, 10.5, FULL - 55);
      });
    }

    function table(lines, x, top, h, frameRows) {
      const size = Math.min(9.2, h * 1.68);
      const edge = COLS.reduce((a, w) => a.concat(a.at(-1) + w), [x]);
      const mid = i => (edge[i] + edge[i + 1]) / 2;
      const verticals = (y, which) => which.forEach(i => line(edge[i], y, edge[i], y + h));

      rect(x, top, HALF, h, "--brand-evergreen");
      const head = { bold: true, align: "center", color: "--surface-page" };
      [["S.No", 0], ["Product Name", 1], ["Weight", 2], ["Price", 3]].forEach(([s, i]) => text(s, mid(i), top + h / 2, size, COLS[i] - 0.8, head));
      text("Quantity", (edge[4] + edge[6]) / 2, top + h / 2, size, COLS[4] + COLS[5] - 1, head);
      [1, 2, 3, 4].forEach(i => items.push({ t: "line", x1: edge[i], y1: top, x2: edge[i], y2: top + h, lw: 0.2, color: "--surface-page" }));

      lines.forEach((l, n) => {
        const y = top + (n + 1) * h, cy = y + h / 2;
        if (l.band !== undefined) {
          rect(x, y, HALF, h, "--brand-sand-dune");
          text(l.band, x + HALF / 2, cy, size, HALF - 3, { bold: true, align: "center" });
          line(x, y, x + HALF, y, 0.4);
          line(x, y + h, x + HALF, y + h, 0.4);
          return;
        }
        const r = l.row;
        verticals(y, [1, 2, 3, 4, 5]);
        text(r.sno, mid(0), cy, size, COLS[0] - 0.8, { align: "center" });
        text(r.name, edge[1] + 0.8, cy, size, COLS[1] - 1.4);
        text(r.weight, mid(2), cy, size, COLS[2] - 1, { align: "center" });
        text(priceText(r.price), mid(3), cy, size, COLS[3] - 1, { align: "center" });
        if (r.qty) text(r.qty, mid(4), cy, size, COLS[4] - 0.8, { bold: true, align: "center" });
        line(x, y + h, x + HALF, y + h);
      });
      rect(x, top, HALF, (frameRows + 1) * h, null, "--brand-evergreen", 0.5);
    }

    const count = Math.max(1, Math.ceil(columns.length / 2));
    for (let p = 0; p < count; p++) {
      items = [];
      const top = p ? TABLE_TOP_N : TABLE_TOP_1;
      const cap = p ? rest : first;
      const h = (BOTTOM - top) / (cap + 1);
      if (!p) { header(); customer(); }
      const pair = columns.slice(p * 2, p * 2 + 2);
      const frameRows = Math.max(...pair.map(c => c.length));
      pair.forEach((lines, side) => { if (lines.length) table(lines, M + side * (HALF + GAP), top, h, frameRows); });
      if (sheet.isSample) text("SAMPLE DATA - not real prices", M, 293, 8, 80, { bold: true, color: "--status-sale" });
      else if (sheet.footer) text(sheet.footer, M, 293, 8.5, 150, { bold: true });
      if (count > 1) text(`Page ${p + 1} of ${count}`, PAGE_W - M, 293, 7.5, 40, { align: "right", color: "--text-secondary" });
      pages.push(items);
    }
    const rowMm = Math.min((BOTTOM - TABLE_TOP_1) / (first + 1), count > 1 ? (BOTTOM - TABLE_TOP_N) / (rest + 1) : Infinity);
    return { pages, columns, rowMm };
  }

  function svg(items, label) {
    const colour = c => (c ? `var(${c})` : "none");
    const body = items.map(i => {
      if (i.t === "rect") return `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="${i.r}" style="fill:${colour(i.fill)};stroke:${colour(i.stroke)};stroke-width:${i.stroke ? i.lw : 0}"/>`;
      if (i.t === "line") return `<line x1="${i.x1}" y1="${i.y1}" x2="${i.x2}" y2="${i.y2}" style="stroke:var(${i.color});stroke-width:${i.lw}"/>`;
      if (i.t === "image") return `<image href="${SHEET_ASSETS[i.asset].src}" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}"/>`;
      const anchor = { left: "start", center: "middle", right: "end" }[i.align];
      return `<text x="${i.x}" y="${i.y}" text-anchor="${anchor}" textLength="${i.width}" lengthAdjust="spacingAndGlyphs" style="font-family:var(--font);font-size:${i.size * PT}px;font-weight:${i.bold ? 700 : 400};fill:var(${i.color});white-space:pre">${UI.esc(i.text)}</text>`;
    }).join("");
    return `<svg class="sheet-page" viewBox="0 0 ${PAGE_W} ${PAGE_H}" role="img" aria-label="${UI.esc(label)}"><rect width="${PAGE_W}" height="${PAGE_H}" style="fill:var(--surface-page)"/>${body}</svg>`;
  }

  window.SheetLayout = { build, svg, paginate, FIELDS };
})();

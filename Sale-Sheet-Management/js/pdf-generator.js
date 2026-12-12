/* Draws the shared sheet layout with jsPDF. Colours are read from the CSS tokens. */
(function () {
  /* Any CSS colour token -> [r, g, b] */
  function token(name) {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }

  async function imageToDataUrl(url) {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function newDoc() {
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    doc.addFileToVFS("figtree-400.ttf", FIGTREE_PDF.regular);
    doc.addFont("figtree-400.ttf", "Figtree", "normal");
    doc.addFileToVFS("figtree-700.ttf", FIGTREE_PDF.bold);
    doc.addFont("figtree-700.ttf", "Figtree", "bold");
    return doc;
  }

  let ruler;
  const PdfGenerator = {
    measure(text, size, bold) {
      ruler ||= newDoc();
      ruler.setFont("Figtree", bold ? "bold" : "normal").setFontSize(size);
      return ruler.getTextWidth(text);
    },
    layout(sheet) { return SheetLayout.build(sheet, this.measure); },
    async build(sheet) {
      const doc = newDoc(), cache = new Map();
      const colour = name => cache.get(name) || cache.set(name, token(name)).get(name);
      /* Pre-fetch external images as data URLs so jsPDF can embed them. */
      const imgCache = new Map();
      for (const [key, asset] of Object.entries(SHEET_ASSETS)) {
        if (!asset.src.startsWith("data:")) {
          imgCache.set(key, await imageToDataUrl(asset.src));
        } else {
          imgCache.set(key, asset.src);
        }
      }
      const pages = await Promise.all(this.layout(sheet).pages.map(async (items, n) => {
        if (n) doc.addPage();
        for (const i of items) {
          if (i.t === "rect") {
            if (i.fill) doc.setFillColor(...colour(i.fill));
            if (i.stroke) doc.setDrawColor(...colour(i.stroke)).setLineWidth(i.lw);
            const style = i.fill && i.stroke ? "FD" : i.fill ? "F" : "S";
            if (i.r) doc.roundedRect(i.x, i.y, i.w, i.h, i.r, i.r, style); else doc.rect(i.x, i.y, i.w, i.h, style);
          } else if (i.t === "line") {
            doc.setDrawColor(...colour(i.color)).setLineWidth(i.lw).line(i.x1, i.y1, i.x2, i.y2);
          } else if (i.t === "image") {
            const src = imgCache.get(i.asset) || SHEET_ASSETS[i.asset].src;
            doc.addImage(src, "PNG", i.x, i.y, i.w, i.h, i.asset, "FAST");
          } else {
            doc.setFont("Figtree", i.bold ? "bold" : "normal").setFontSize(i.size).setTextColor(...colour(i.color)).text(i.text, i.x, i.y, { align: i.align });
          }
        }
      }));
      doc.setProperties({ title: "The Good Health - Sale Sheet" });
      return doc;
    },
    filename() { return `TGH-Sale-Sheet-${UI.today()}.pdf`; }
  };
  window.PdfGenerator = PdfGenerator;
})();

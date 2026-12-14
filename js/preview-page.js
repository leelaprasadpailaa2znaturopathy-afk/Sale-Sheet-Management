(function () {
  const fields = {};          // customer details stay on this screen only, never stored
  let removeOpen = false, headerOpen = false;
  App.start("preview", function render(session) {
    const admin = session.role === "admin", settings = Store.settings();
    const sheet = Sale.document(), main = UI.$(".main");
    if (!sheet || !sheet.rows.length) {
      main.innerHTML = `<h1 class="no-print">Sale Sheet</h1><div class="card muted stack no-print">
        <p>${admin ? "No products added to the sale sheet yet." : "No sale sheet is saved in this browser."}</p></div>`;
      return;
    }
    const input = (name, label, value) => `<label class="field">${label}<input type="text" name="${name}" maxlength="80" value="${UI.esc(value)}"></label>`;
    main.innerHTML = `
      <div class="page-head no-print"><h1>Sale Sheet Preview</h1>
        <div class="row">
          <span class="badge" id="state"></span>
          ${admin ? '<button type="button" class="btn" id="save">Save sale sheet</button>' : ""}
          <button type="button" class="btn" id="print">Print</button>
          <button type="button" class="btn primary" id="download">Download PDF</button>
        </div>
      </div>
      <p class="msg no-print" id="summary" role="status"></p>
      <details class="card no-print"><summary>Fill customer details (optional)</summary>
        <p><small>Leave empty to write by hand. These are not saved.</small></p>
        <form class="fields" id="customer">${SheetLayout.FIELDS.map(([k, l]) => input(k, l, fields[k] || "")).join("")}</form></details>
      ${admin ? `<details class="card no-print" id="header-box" ${headerOpen ? "open" : ""}><summary>Header: Logo, website &amp; contact numbers</summary>
        <form class="fields" id="company">
          <label class="field">Print sheet logo
            <select name="logo">
              <option value="logo" ${(settings.logo || "logo") === "logo" ? "selected" : ""}>${UI.esc(SHEET_ASSETS.logo.label)}</option>
              <option value="logo2" ${settings.logo === "logo2" ? "selected" : ""}>${UI.esc(SHEET_ASSETS.logo2.label)}</option>
            </select>
          </label>
          ${input("website", "Website", settings.website)}${input("contacts", "Contact numbers", settings.contacts)}
        </form></details>
        <details class="card no-print" id="remove-box" ${removeOpen ? "open" : ""}><summary>Edit or remove products (${sheet.rows.length} on sheet)</summary>
        <ul class="remove-list">${sheet.rows.map(r => `<li><span>${r.sno}. ${UI.esc(r.name)} <small>${UI.esc(r.weight)} · ₹${UI.price(r.price)}</small></span>
          <span class="row"><button type="button" class="icon-btn" data-edit="${UI.esc(r.id)}" aria-label="Edit ${UI.esc(r.name)}" title="Edit">${UI.icon("edit")}</button>
          <button type="button" class="icon-btn danger" data-remove="${UI.esc(r.id)}" aria-label="Remove ${UI.esc(r.name)}" title="Remove">${UI.icon("trash")}</button></span></li>`).join("")}</ul></details>` : ""}
      <div class="pages" id="pages"></div>`;

    const current = () => Object.assign(Sale.document(), { fields });
    const draw = () => {
      const s = current(), layout = PdfGenerator.layout(s), n = layout.pages.length;
      UI.$("#pages").innerHTML = layout.pages.map((items, i) => SheetLayout.svg(items, `Sale sheet page ${i + 1} of ${n}`)).join("");
      let note = `${s.rows.length} products on ${n === 1 ? "1 page" : n + " pages"}.`;
      UI.$("#summary").textContent = note;
      const stored = Sale.saved();
      const same = stored && Sale.items(stored.items).map(p => p.id).sort().join() === [...Sale.selection()].sort().join();
      const badge = UI.$("#state");
      badge.textContent = !admin ? "Saved " + UI.dateTime(stored.savedAt) : same ? "Saved" : "Not saved yet";
      badge.className = "badge" + (!admin || same ? " success" : "");
    };
    const save = () => {
      try { Sale.save(); draw(); return true; }
      catch (e) { UI.toast(e.message, "error"); return false; }
    };
    UI.$("#customer").oninput = e => { fields[e.target.name] = e.target.value; draw(); };
    UI.$$("form", main).forEach(f => { f.onsubmit = e => e.preventDefault(); });
    UI.$("#print").onclick = () => window.print();
    UI.$("#download").onclick = async () => {
      const btn = UI.$("#download");
      btn.disabled = true;
      btn.textContent = "Generating PDF...";
      try {
        const doc = await PdfGenerator.build(current());
        doc.save(PdfGenerator.filename());
        UI.toast("PDF downloaded.");
      } catch (err) {
        console.error(err);
        UI.toast("Could not generate PDF: " + err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Download PDF";
      }
    };
    draw();

    if (admin) {
      UI.$("#save").onclick = () => { if (save()) UI.toast("Sale sheet saved."); };
      UI.$("#company").oninput = e => { Store.saveSettings({ [e.target.name]: e.target.value }); draw(); };
      UI.$("#company").onchange = e => { Store.saveSettings({ [e.target.name]: e.target.value }); draw(); };
      UI.$("#header-box").ontoggle = e => { headerOpen = e.target.open; };
      UI.$("#remove-box").ontoggle = e => { removeOpen = e.target.open; };
      UI.$("#remove-box").onclick = async e => {
        const editBtn = e.target.closest("[data-edit]");
        if (editBtn) {
          const p = Store.data().products.find(x => x.id === editBtn.dataset.edit);
          if (p && await Products.openForm(p)) render(session);
          return;
        }
        const remBtn = e.target.closest("[data-remove]");
        if (remBtn) { Sale.setSelected(remBtn.dataset.remove, false); render(session); }
      };
    }
  });
})();

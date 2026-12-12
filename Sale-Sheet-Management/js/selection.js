(function () {
  const state = { q: "", cat: "" };
  App.start("selection", function render(session) {
    const data = Store.data(), counts = Categories.counts(data), names = new Map(data.categories.map(c => [c.id, c.name]));
    if (!names.has(state.cat)) state.cat = "";
    UI.$(".main").innerHTML = `
      <div class="page-head"><h1>Select Products for Sale</h1></div>
      <input type="search" id="q" value="${UI.esc(state.q)}" placeholder="Search by product name, code or category" aria-label="Search products">
      <div class="picker">
        <nav class="panel" aria-label="Categories"><span class="label">Categories (${data.categories.length})</span><ul class="cat-list" id="cats"></ul></nav>
        <section class="stack">
          <label class="row"><input type="checkbox" id="all"><span id="all-label"></span></label>
          <div class="table-wrap"><table><thead><tr><th><span class="label">Pick</span></th><th>Product name</th><th>Weight</th><th class="num">Price (₹)</th><th class="actions">Edit</th></tr></thead><tbody id="rows"></tbody></table></div>
        </section>
        <aside class="panel selected-panel" aria-label="Selected products">
          <h3 id="total" role="status"></h3>
          <ul class="picked" id="picked"></ul>
          <button type="button" class="btn sm danger" id="clear">Clear all</button>
          <a class="btn primary" id="next" href="preview.html">Continue to preview</a>
        </aside>
      </div>`;

    let visible = [];
    const draw = () => {
      const selected = Sale.selection(data);
      visible = Products.filter(data, state.q, state.cat);
      const per = new Map();
      data.products.forEach(p => { if (selected.has(p.id)) per.set(p.categoryId, (per.get(p.categoryId) || 0) + 1); });
      const catScroll = UI.$("#cats").scrollTop;
      UI.$("#cats").innerHTML = [{ id: "", name: "All products" }, ...data.categories].map(c => {
        const total = c.id ? counts.get(c.id) || 0 : data.products.length, sel = c.id ? per.get(c.id) || 0 : selected.size;
        return `<li><button type="button" data-cat="${UI.esc(c.id)}" aria-pressed="${c.id === state.cat}"><span>${UI.esc(c.name)}</span><span>${sel ? sel + "/" : ""}${total}</span></button></li>`;
      }).join("");
      UI.$("#cats").scrollTop = catScroll;
      UI.$("#rows").innerHTML = visible.map(p => {
        const on = selected.has(p.id);
        return `<tr data-id="${UI.esc(p.id)}" class="${on ? "selected" : ""}"><td><input type="checkbox" ${on ? "checked" : ""} aria-label="Select ${UI.esc(p.name)}"></td>
          <td>${UI.esc(p.name)}${p.status === "Inactive" ? ' <span class="badge">Inactive</span>' : ""}${state.cat ? "" : `<br><small>${UI.esc(names.get(p.categoryId))}</small>`}</td>
          <td>${UI.esc(p.unit) || "-"}</td><td class="num">${UI.price(p.price)}</td>
          <td class="actions"><button type="button" class="icon-btn" data-edit="${UI.esc(p.id)}" aria-label="Edit ${UI.esc(p.name)}" title="Edit">${UI.icon("edit")}</button></td></tr>`;
      }).join("") || '<tr><td colspan="5" class="empty">No products match. Try another search or category.</td></tr>';

      const on = visible.filter(p => selected.has(p.id)).length, all = UI.$("#all");
      all.checked = visible.length > 0 && on === visible.length;
      all.indeterminate = on > 0 && on < visible.length;
      all.disabled = !visible.length;
      UI.$("#all-label").textContent = state.q ? `Select all ${visible.length} search results`
        : state.cat ? `Select all in ${names.get(state.cat)} (${visible.length})` : `Select all products (${visible.length})`;

      UI.$("#total").textContent = `Total selected: ${selected.size}`;
      let last = null;
      const scroll = UI.$("#picked").scrollTop;
      UI.$("#picked").innerHTML = Sale.items(selected, data).map(p => {
        const head = p.categoryId !== last ? `<li class="group">${UI.esc(names.get(p.categoryId))}</li>` : "";
        last = p.categoryId;
        return `${head}<li><span>${UI.esc(p.name)}</span><span class="row"><button type="button" class="icon-btn" data-edit="${UI.esc(p.id)}" aria-label="Edit ${UI.esc(p.name)}" title="Edit">${UI.icon("edit")}</button><button type="button" class="icon-btn danger" data-remove="${UI.esc(p.id)}" aria-label="Remove ${UI.esc(p.name)}" title="Remove">${UI.icon("trash")}</button></span></li>`;
      }).join("") || '<li class="empty">Nothing selected yet.</li>';
      UI.$("#picked").scrollTop = scroll;
      UI.$("#clear").disabled = !selected.size;
    };

    UI.$("#q").oninput = e => { state.q = e.target.value; draw(); };
    UI.$("#cats").onclick = e => { const b = e.target.closest("[data-cat]"); if (b) { state.cat = b.dataset.cat; draw(); } };
    UI.$("#all").onchange = e => { Sale.setSelected(visible.map(p => p.id), e.target.checked); draw(); };
    UI.$("#rows").onclick = async e => {
      const editBtn = e.target.closest("[data-edit]");
      if (editBtn) {
        const p = data.products.find(x => x.id === editBtn.dataset.edit);
        if (p && await Products.openForm(p)) render(session);
        return;
      }
      const tr = e.target.closest("tr[data-id]");
      if (!tr) return;
      const box = tr.querySelector("input");
      const on = e.target === box ? box.checked : !box.checked;
      Sale.setSelected(tr.dataset.id, on); draw();
      UI.$(`tr[data-id="${CSS.escape(tr.dataset.id)}"] input`)?.focus({ preventScroll: true });
    };
    UI.$("#picked").onclick = async e => {
      const editBtn = e.target.closest("[data-edit]");
      if (editBtn) {
        const p = data.products.find(x => x.id === editBtn.dataset.edit);
        if (p && await Products.openForm(p)) render(session);
        return;
      }
      const b = e.target.closest("[data-remove]");
      if (b) { Sale.setSelected(b.dataset.remove, false); draw(); }
    };
    UI.$("#clear").onclick = async () => {
      if (await UI.confirm("Clear all selections?", `This removes all ${Sale.selection().size} selected products. The saved sale sheet stays as it is.`, "Clear all", true)) { Sale.clear(); draw(); }
    };
    draw();
  });
})();
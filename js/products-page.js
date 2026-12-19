(function () {
  const state = { q: new URLSearchParams(location.search).get("q") || "", cat: new URLSearchParams(location.search).get("cat") || "", sel: false };
  App.start("products", function render(session) {
    const admin = session.role === "admin", data = Store.data(), counts = Categories.counts(data), selected = Sale.selection(data);
    if (!data.categories.some(c => c.id === state.cat)) state.cat = "";
    const sortedCats = [...data.categories].sort((a, b) => a.name.localeCompare(b.name));
    UI.$(".main").innerHTML = `
      <div class="page-head"><h1>${admin ? "Product Management" : "Products"}</h1>
        ${admin ? '<button type="button" class="btn primary" id="add">+ Add product</button>' : '<span class="badge">Read only</span>'}</div>
      <div class="row toolbar">
        <input class="grow" type="search" id="q" value="${UI.esc(state.q)}" placeholder="Search by product name, code or category" aria-label="Search products">
        <select id="cat" aria-label="Filter by category"><option value="">All categories (${data.products.length})</option>
          ${sortedCats.map(c => `<option value="${UI.esc(c.id)}" ${c.id === state.cat ? "selected" : ""}>${UI.esc(c.name)} (${counts.get(c.id) || 0})</option>`).join("")}</select>
        <label class="row" style="gap:var(--space-2);white-space:nowrap;cursor:pointer;"><input type="checkbox" id="sel-only" ${state.sel ? "checked" : ""}>Selected only (${selected.size})</label>
      </div>
      <small id="count" role="status"></small>
      <div class="table-wrap"><table>
        <thead><tr><th>Product name</th><th>Weight</th><th>Code</th><th>Category</th><th class="num">Price (₹)</th><th>Status</th>${admin ? '<th class="actions">Actions</th>' : ""}</tr></thead>
        <tbody id="rows"></tbody></table></div>`;
    const names = new Map(data.categories.map(c => [c.id, c.name]));
    const draw = () => {
      const list = Products.filter(data, state.q, state.cat)
        .filter(p => !state.sel || selected.has(p.id))
        .sort((a, b) => Number(!!String(a.unit || "").trim()) - Number(!!String(b.unit || "").trim()));
      const missingCount = list.filter(p => !String(p.unit || "").trim()).length;
      UI.$("#count").textContent = `Showing ${list.length} of ${data.products.length} products${missingCount ? ` (${missingCount} missing weight)` : ""}`;
      UI.$("#rows").innerHTML = list.map(p => {
        const noWeight = !String(p.unit || "").trim();
        return `<tr data-id="${UI.esc(p.id)}" class="${noWeight ? "missing-weight" : ""}">
        <td>${UI.esc(p.name)}</td><td>${noWeight ? '<span class="badge sale">Missing</span>' : UI.esc(p.unit)}</td><td>${UI.esc(p.code) || "-"}</td>
        <td>${UI.esc(names.get(p.categoryId))}</td><td class="num">${UI.price(p.price)}</td>
        <td><span class="badge ${p.status === "Active" ? "success" : ""}">${p.status}</span></td>
        ${admin ? `<td class="actions"><button class="icon-btn" data-act="edit" aria-label="Edit ${UI.esc(p.name)}" title="Edit">${UI.icon("edit")}</button>
          <button class="icon-btn danger" data-act="delete" aria-label="Delete ${UI.esc(p.name)}" title="Delete">${UI.icon("trash")}</button></td>` : ""}
      </tr>`;
      }).join("") || `<tr><td colspan="7" class="empty">No products match. Try another search or category.</td></tr>`;
    };
    UI.$("#q").oninput = e => { state.q = e.target.value; draw(); };
    UI.$("#cat").onchange = e => { state.cat = e.target.value; draw(); };
    UI.$("#sel-only").onchange = e => { state.sel = e.target.checked; draw(); };
    draw();
    if (!admin) return;
    UI.$("#add").onclick = async () => { if (await Products.openForm(null, { categoryId: state.cat })) render(session); };
    UI.$("#rows").onclick = async e => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const p = data.products.find(x => x.id === b.closest("tr").dataset.id);
      if (b.dataset.act === "edit") { if (await Products.openForm(p)) render(session); }
      else if (await UI.confirm("Delete product?", `"${p.name}" will be removed. You can restore it from History.`, "Delete", true)) {
        Products.remove(p.id); UI.toast("Product deleted."); render(session);
      }
    };
  });
})();

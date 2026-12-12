(function () {
  const state = { q: "", type: "" };
  App.start("history", function render(session) {
    const all = History_.all();
    UI.$(".main").innerHTML = `
      <div class="page-head"><h1>Product History</h1></div>
      <div class="row toolbar">
        <input class="grow" type="search" id="q" value="${UI.esc(state.q)}" placeholder="Search by product name or ID" aria-label="Search history">
        <select id="type" aria-label="Filter by change type"><option value="">All changes</option>${["added", "updated", "deleted", "restored", "imported"].map(t => `<option ${t === state.type ? "selected" : ""}>${t}</option>`).join("")}</select>
      </div>
      <div class="table-wrap"><table><thead><tr><th>When</th><th>Type</th><th>Product</th><th>Change</th><th class="actions">Restore</th></tr></thead><tbody id="rows"></tbody></table></div>`;
    const fields = [["name", "Name"], ["code", "Code"], ["unit", "Weight"], ["categoryName", "Category"], ["price", "Price"], ["status", "Status"]];
    const show = (k, v) => k === "price" ? "₹" + UI.price(v) : (v || "-");
    const describe = h => {
      if (h.type === "imported") return UI.esc(h.after.name);
      if (h.before && h.after) return fields.filter(([k]) => h.before[k] !== h.after[k]).map(([k, l]) =>
        `${l}: <del>${UI.esc(show(k, h.before[k]))}</del> → <strong>${UI.esc(show(k, h.after[k]))}</strong>`).join("<br>") || "No field changes";
      const v = h.after || h.before;
      return `${UI.esc(v.categoryName)}, ₹${UI.price(v.price)}`;
    };
    const draw = () => {
      const q = state.q.trim().toLowerCase();
      const list = all.filter(h => (!state.type || h.type === state.type) &&
        (!q || [h.productId, h.before?.name, h.after?.name].some(v => String(v || "").toLowerCase().includes(q))));
      UI.$("#rows").innerHTML = list.map(h => {
        const button = (which, label) => `<button type="button" class="btn sm" data-entry="${h.entryId}" data-which="${which}">${label}</button>`;
        const buttons = h.type === "imported" ? "" : h.type === "deleted" ? button("before", "Restore product")
          : h.before ? button("before", "Restore previous") : button("after", "Restore this version");
        return `<tr><td><small>${UI.dateTime(h.at)}<br>by ${UI.esc(h.by)}</small></td>
          <td><span class="badge ${h.type === "deleted" ? "sale" : h.type === "added" ? "success" : ""}">${h.type}</span></td>
          <td>${h.type === "imported" ? "-" : `${UI.esc((h.after || h.before).name)}<br><small>${UI.esc(h.productId)}</small>`}</td>
          <td class="change">${describe(h)}</td><td class="actions">${buttons}</td></tr>`;
      }).join("") || '<tr><td colspan="5" class="empty">No history to show.</td></tr>';
    };
    UI.$("#q").oninput = e => { state.q = e.target.value; draw(); };
    UI.$("#type").onchange = e => { state.type = e.target.value; draw(); };
    UI.$("#rows").onclick = async e => {
      const b = e.target.closest("[data-entry]");
      if (!b) return;
      const h = all.find(x => x.entryId === b.dataset.entry), v = h[b.dataset.which];
      if (!await UI.confirm("Restore this version?", `${v.name}: ${v.categoryName}, ₹${UI.price(v.price)}. This replaces the current version of product ${h.productId}.`, "Restore")) return;
      try { History_.restore(h.entryId, b.dataset.which); UI.toast("Version restored."); render(session); }
      catch (err) { UI.toast(err.message, "error"); }
    };
    draw();
  });
})();

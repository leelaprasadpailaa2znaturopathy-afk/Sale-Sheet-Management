App.start("categories", function render(session) {
  const data = Store.data(), counts = Categories.counts(data);
  const sortedCats = [...data.categories].sort((a, b) => a.name.localeCompare(b.name));
  UI.$(".main").innerHTML = `
    <div class="page-head"><h1>Categories</h1><button type="button" class="btn primary" id="add">+ Add category</button></div>
    <small>${data.categories.length} categories, ${data.products.length} products</small>
    <div class="table-wrap"><table><thead><tr><th>Category</th><th class="num">Products</th><th class="actions">Actions</th></tr></thead><tbody id="rows">
    ${sortedCats.map(c => `<tr data-id="${UI.esc(c.id)}"><td><a href="products.html?cat=${encodeURIComponent(c.id)}">${UI.esc(c.name)}</a></td>
      <td class="num">${counts.get(c.id) || 0}</td><td class="actions">
      <button class="icon-btn" data-act="edit" aria-label="Rename ${UI.esc(c.name)}" title="Rename">${UI.icon("edit")}</button>
      <button class="icon-btn danger" data-act="delete" aria-label="Delete ${UI.esc(c.name)}" title="Delete">${UI.icon("trash")}</button></td></tr>`).join("") || '<tr><td colspan="3" class="empty">No categories yet.</td></tr>'}
    </tbody></table></div>`;

  const nameForm = cat => UI.modal({
    title: cat ? "Rename category" : "Add category",
    body: `<label class="field">Category name<input type="text" name="name" maxlength="80" value="${UI.esc(cat?.name || "")}"></label>`,
    onSubmit: f => { Categories.save(f.elements.name.value, cat?.id); }
  });
  UI.$("#add").onclick = async () => { if (await nameForm()) { UI.toast("Category added."); render(session); } };
  UI.$("#rows").onclick = async e => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const cat = data.categories.find(c => c.id === b.closest("tr").dataset.id), n = counts.get(cat.id) || 0;
    let done;
    if (b.dataset.act === "edit") done = await nameForm(cat);
    else if (!n) {
      done = await UI.confirm("Delete category?", `"${cat.name}" has no products.`, "Delete", true);
      if (done) Categories.remove(cat.id);
    } else done = await UI.modal({
      title: `Delete "${cat.name}"?`, confirm: "Delete category", danger: true,
      body: `<p>This category has ${n} product(s). Choose what happens to them.</p>
        <label class="field">Products<select name="choice"><option value="">Choose an option</option>
        ${sortedCats.filter(c => c.id !== cat.id).map(c => `<option value="${UI.esc(c.id)}">Move to ${UI.esc(c.name)}</option>`).join("")}
        <option value="__delete">Delete all ${n} product(s)</option></select></label>`,
      onSubmit: f => {
        const v = f.elements.choice.value;
        if (!v) return "Choose where the products go.";
        Categories.remove(cat.id, v === "__delete" ? { deleteProducts: true } : { moveTo: v });
      }
    });
    if (done) { UI.toast("Categories updated."); render(session); }
  };
});

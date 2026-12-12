/* Product operations: validate, add, edit, delete, search. */
(function () {
  const Products = {
    newId(prefix, list) {
      const used = new Set(list.map(x => x.id));
      /* Also avoid ids that exist only in history, so a restore never overwrites a newer product. */
      History_.all().forEach(h => used.add(h.productId));
      let n = list.length + 1, id;
      do { id = prefix + String(n++).padStart(4, "0"); } while (used.has(id));
      return id;
    },

    findDuplicateCode(data, code, ownId) {
      const c = String(code || "").trim().toLowerCase();
      return c ? data.products.find(p => p.id !== ownId && String(p.code).trim().toLowerCase() === c) : undefined;
    },

    validate(data, input, id) {
      const errors = {};
      const name = String(input.name || "").trim();
      const code = String(input.code || "").trim();
      const priceText = String(input.price ?? "").trim();
      const price = Number(priceText);
      const unit = UI.formatWeight(input.unit);
      if (!name) errors.name = "Enter a product name.";
      else if (name.length > 120) errors.name = "Use 120 characters or fewer.";
      else if (data.products.some(p => p.id !== id && p.categoryId === input.categoryId && p.unit === unit && p.name.toLowerCase() === name.toLowerCase()))
        errors.name = "This category already has a product with this name and unit.";
      if (priceText === "" || !Number.isFinite(price) || price < 0) errors.price = "Enter a price of 0 or more.";
      if (!data.categories.some(c => c.id === input.categoryId)) errors.categoryId = "Choose a category.";
      const dup = this.findDuplicateCode(data, code, id);
      if (dup) errors.code = `Code already used by "${dup.name}".`;
      return {
        errors,
        value: { name, code, price: Math.round(price * 100) / 100, categoryId: input.categoryId, unit, status: input.status === "Inactive" ? "Inactive" : "Active" }
      };
    },

    save(input, id) {
      Auth.assertAdmin();
      const data = Store.data();
      const { errors, value } = this.validate(data, input, id);
      if (Object.keys(errors).length) return { errors };
      if (id) {
        const p = data.products.find(x => x.id === id);
        if (!p) return { errors: { name: "This product was deleted. Close and refresh." } };
        if (Object.keys(value).every(k => p[k] === value[k])) return { product: p, unchanged: true };
        const before = History_.snapshot(data, p);
        Object.assign(p, value);
        Store.saveData(data);
        History_.add(History_.entry("updated", id, before, History_.snapshot(data, p)));
        return { product: p };
      }
      const p = Object.assign({ id: this.newId("P", data.products), raw: {} }, value);
      data.products.push(p);
      Store.saveData(data);
      History_.add(History_.entry("added", p.id, null, History_.snapshot(data, p)));
      return { product: p };
    },

    remove(id) {
      Auth.assertAdmin();
      const data = Store.data();
      const p = data.products.find(x => x.id === id);
      if (!p) return;
      const before = History_.snapshot(data, p);
      data.products = data.products.filter(x => x.id !== id);
      Store.saveData(data);
      History_.add(History_.entry("deleted", id, before, null));
    },

    /* Search by name, code or category name; optional category filter. */
    filter(data, query, categoryId) {
      const q = String(query || "").trim().toLowerCase();
      const names = new Map(data.categories.map(c => [c.id, c.name]));
      return this.ordered(data).filter(p =>
        (!categoryId || p.categoryId === categoryId) &&
        (!q || [p.name, p.code, names.get(p.categoryId)].some(v => String(v || "").toLowerCase().includes(q))));
    },

    /* Categories sorted alphabetically, then products alphabetically within each category. */
    ordered(data) {
      const sortedCats = [...data.categories].sort((a, b) => a.name.localeCompare(b.name));
      const rank = new Map(sortedCats.map((c, i) => [c.id, i]));
      return [...data.products].sort((a, b) => {
        const ra = rank.get(a.categoryId) ?? 9999;
        const rb = rank.get(b.categoryId) ?? 9999;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      });
    },

    openForm(product, defaults = {}) {
      const data = Store.data();
      const v = product || Object.assign({ name: "", code: "", price: "", unit: "", status: "Active", categoryId: "" }, defaults);
      const field = (key, label, control) => `<label class="field ${key === "name" ? "wide" : ""}">${label}${control}<span class="error" data-error="${key}"></span></label>`;
      const text = (key, type = "text", extra = "") => `<input type="${type}" name="${key}" value="${UI.esc(v[key])}" ${extra}>`;
      return UI.modal({
        title: product ? "Edit product" : "Add product",
        body: `<div class="form-grid">
          ${field("name", "Product name *", text("name"))}
          ${field("code", "Code", text("code"))}
          ${field("unit", "Weight", text("unit", "text", 'placeholder="e.g. 500 g"'))}
          ${field("categoryId", "Category *", `<select name="categoryId"><option value="">Choose a category</option>${data.categories.map(c => `<option value="${UI.esc(c.id)}" ${c.id === v.categoryId ? "selected" : ""}>${UI.esc(c.name)}</option>`).join("")}</select>`)}
          ${field("price", "Price (₹) *", text("price", "number", 'min="0" step="0.01"'))}
          ${field("status", "Status", `<select name="status">${["Active", "Inactive"].map(s => `<option ${s === v.status ? "selected" : ""}>${s}</option>`).join("")}</select>`)}
        </div>`,
        onSubmit: form => {
          const result = this.save(Object.fromEntries(new FormData(form)), product?.id);
          UI.$$("[data-error]", form).forEach(el => {
            const msg = result.errors?.[el.dataset.error] || "";
            el.textContent = msg;
            form.elements[el.dataset.error].setAttribute("aria-invalid", String(!!msg));
          });
          if (result.errors) return false;
          UI.toast(result.unchanged ? "No changes to save." : "Product saved.");
          return true;
        }
      });
    }
  };

  window.Products = Products;
})();

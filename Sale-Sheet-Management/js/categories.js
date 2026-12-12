/* Category operations. */
(function () {
  const Categories = {
    counts(data) {
      return data.products.reduce((m, p) => m.set(p.categoryId, (m.get(p.categoryId) || 0) + 1), new Map());
    },
    save(name, id) {
      Auth.assertAdmin();
      const data = Store.data();
      const clean = String(name || "").trim();
      if (!clean) throw new Error("Enter a category name.");
      if (data.categories.some(c => c.id !== id && c.name.toLowerCase() === clean.toLowerCase())) throw new Error("A category with this name already exists.");
      if (id) {
        const cat = data.categories.find(c => c.id === id);
        if (cat.name === clean) return;
        const affected = data.products.filter(p => p.categoryId === id);
        const before = affected.map(p => History_.snapshot(data, p));
        cat.name = clean;
        Store.saveData(data);
        History_.add(affected.map((p, i) => History_.entry("updated", p.id, before[i], History_.snapshot(data, p))));
      } else {
        data.categories.push({ id: Products.newId("C", data.categories), name: clean, raw: {} });
        Store.saveData(data);
      }
    },
    /* action: { moveTo: categoryId } or { deleteProducts: true }. Required when the category has products. */
    remove(id, action = {}) {
      Auth.assertAdmin();
      const data = Store.data();
      const affected = data.products.filter(p => p.categoryId === id);
      const target = data.categories.find(c => c.id === action.moveTo && c.id !== id);
      if (affected.length && !target && !action.deleteProducts) throw new Error("Choose what happens to the products first.");
      const entries = affected.map(p => {
        const before = History_.snapshot(data, p);
        if (target) { p.categoryId = target.id; return History_.entry("updated", p.id, before, History_.snapshot(data, p)); }
        return History_.entry("deleted", p.id, before, null);
      });
      if (!target) data.products = data.products.filter(p => p.categoryId !== id);
      data.categories = data.categories.filter(c => c.id !== id);
      Store.saveData(data);
      if (entries.length) History_.add(entries);
    }
  };
  window.Categories = Categories;
})();

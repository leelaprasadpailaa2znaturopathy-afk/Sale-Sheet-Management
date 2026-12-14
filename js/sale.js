/* Selection state and the single active sale sheet. */
(function () {
  const Sale = {
    /* Selected ids that still exist. Deleted products drop out, and return if restored. */
    selection(data = Store.data()) {
      const ids = new Set(Store.get(Store.KEYS.selection, []));
      return new Set(data.products.filter(p => ids.has(p.id)).map(p => p.id));
    },
    setSelected(ids, on) {
      Auth.assertAdmin();
      const set = new Set(Store.get(Store.KEYS.selection, []));
      [].concat(ids).forEach(id => on ? set.add(id) : set.delete(id));
      Store.set(Store.KEYS.selection, [...set]);
    },
    clear() { Auth.assertAdmin(); Store.set(Store.KEYS.selection, []); },
    saved() { return Store.get(Store.KEYS.sale); },
    items(ids, data = Store.data()) {
      const set = new Set(ids);
      return Products.ordered(data).filter(p => set.has(p.id));
    },
    save() {
      Auth.assertAdmin();
      const ids = [...this.selection()];
      if (!ids.length) throw new Error("Select at least one product first.");
      Store.set(Store.KEYS.sale, { items: ids, savedAt: new Date().toISOString() });
    },
    /* What the preview and PDF show. Admin sees the live selection, staff see the saved sheet.
       Both always use the latest product names, weights and prices. */
    document() {
      const data = Store.data(), saved = this.saved(), s = Store.settings(), admin = Auth.isAdmin();
      if (!admin && !saved) return null;
      const ids = admin ? this.selection(data) : saved.items;
      const names = new Map(data.categories.map(c => [c.id, c.name]));
      return {
        website: s.website, contacts: s.contacts, fit: s.fit, logo: s.logo || "logo", isSample: data.isSample, fields: {},
        rows: this.items(ids, data).map((p, i) => ({
          id: p.id, sno: i + 1, name: p.name, weight: p.unit, price: p.price, categoryId: p.categoryId, category: names.get(p.categoryId)
        }))
      };
    }
  };
  window.Sale = Sale;
})();

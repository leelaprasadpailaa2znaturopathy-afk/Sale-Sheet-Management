/* Product change history and restore. */
(function () {
  const LIMIT = 1000;

  const History = {
    all() { return Store.get(Store.KEYS.history, []); },

    /* Snapshot keeps the category name so a product can be restored even if its category was removed. */
    snapshot(data, product) {
      if (!product) return null;
      const cat = data.categories.find(c => c.id === product.categoryId);
      return Object.assign(structuredClone(product), { categoryName: cat ? cat.name : "" });
    },

    entry(type, productId, before, after) {
      return {
        entryId: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        productId, type, before, after,
        at: new Date().toISOString(), by: Auth.session()?.username || "unknown"
      };
    },

    add(entries) {
      Store.set(Store.KEYS.history, [].concat(entries).concat(this.all()).slice(0, LIMIT));
    },

    /* Put a product back to the given saved version (also brings back deleted products). */
    restore(entryId, which) {
      Auth.assertAdmin();
      const e = this.all().find(x => x.entryId === entryId);
      const version = e && e[which];
      if (!version) throw new Error("That version is no longer available.");
      const data = Store.data();
      let cat = data.categories.find(c => c.id === version.categoryId && c.name === version.categoryName)
             || data.categories.find(c => c.name.toLowerCase() === version.categoryName.toLowerCase())
             || data.categories.find(c => c.id === version.categoryId);
      if (!cat) {
        cat = { id: Products.newId("C", data.categories), name: version.categoryName || "Restored", raw: {} };
        data.categories.push(cat);
      }
      const product = structuredClone(version);
      delete product.categoryName;
      product.categoryId = cat.id;
      const clash = Products.findDuplicateCode(data, product.code, product.id);
      if (clash) throw new Error(`Code ${product.code} is now used by "${clash.name}". Change that code first.`);
      const i = data.products.findIndex(p => p.id === product.id);
      const before = i >= 0 ? this.snapshot(data, data.products[i]) : null;
      if (i >= 0) data.products[i] = product; else data.products.push(product);
      Store.saveData(data);
      this.add(this.entry("restored", product.id, before, this.snapshot(data, product)));
      return product;
    }
  };

  window.History_ = History;
})();

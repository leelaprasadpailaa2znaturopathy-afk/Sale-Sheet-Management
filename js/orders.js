/* Customer orders. Stored in this browser only, under "customerOrders". */
(function () {
  const KEY = "customerOrders", MAX_QTY = 99;

  const Orders = {
    MAX_QTY,
    all() { return Store.get(KEY, []); },

    /* Products on the saved sale sheet, with their sheet serial numbers and latest prices. */
    offered(data = Store.data()) {
      const saved = Sale.saved();
      if (!saved) return [];
      const names = new Map(data.categories.map(c => [c.id, c.name]));
      return Sale.items(saved.items, data).map((p, i) => ({
        id: p.id, sno: i + 1, name: p.name, weight: p.unit, price: p.price, categoryId: p.categoryId, category: names.get(p.categoryId)
      }));
    },

    cleanQty(v) { return Math.min(MAX_QTY, Math.max(0, Math.floor(Number(v)) || 0)); },

    total(items) { return Math.round(items.reduce((sum, i) => sum + i.price * i.qty, 0) * 100) / 100; },

    validate(fields) {
      const errors = {}, mobile = String(fields.mobile || "").replace(/[\s-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, "");
      if (!String(fields.customer || "").trim()) errors.customer = "Enter your name.";
      if (!/^\d{10}$/.test(mobile)) errors.mobile = "Enter a 10-digit mobile number.";
      if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = "Check the email address, or leave it empty.";
      if (!fields.date) errors.date = "Choose the date.";
      return errors;
    },

    /* quantities: { productId: qty }. Names and prices are copied so later edits do not change old orders. */
    create(fields, quantities) {
      if (Object.keys(this.validate(fields)).length) throw new Error("Check your details and try again.");
      const offered = this.offered();
      const items = offered.map(r => Object.assign({}, r, { qty: this.cleanQty(quantities[r.id]) })).filter(r => r.qty);
      if (!items.length) throw new Error("Add a quantity for at least one product.");
      const seq = (Store.settings().orderSeq || 0) + 1;
      const clean = Object.fromEntries(SheetLayout.FIELDS.map(([k]) => [k, String(fields[k] || "").trim()]));
      const order = {
        id: `ORD-${UI.today().replace(/-/g, "")}-${String(seq).padStart(3, "0")}`,
        at: new Date().toISOString(), status: "New", fields: clean, items, offered: offered.map(r => r.id), total: this.total(items)
      };
      Store.set(KEY, [order, ...this.all()]);
      Store.saveSettings({ orderSeq: seq });
      return order;
    },

    setStatus(id, status) {
      if (!Auth.session()) throw new Error("Log in first.");
      Store.set(KEY, this.all().map(o => (o.id === id ? Object.assign(o, { status }) : o)));
    },

    remove(id) {
      Auth.assertAdmin();
      Store.set(KEY, this.all().filter(o => o.id !== id));
    },

    /* The sale sheet with this order's details and quantities filled in. */
    sheet(order, full = false) {
      const s = Store.settings(), data = Store.data();
      let rows = order.items;
      if (full) {
        const mine = new Map(order.items.map(i => [i.id, i]));
        const names = new Map(data.categories.map(c => [c.id, c.name]));
        const current = new Map(data.products.map(p => [p.id, p]));
        rows = order.offered.map(id => {
          if (mine.has(id)) return mine.get(id);
          const p = current.get(id);
          return p && { id, name: p.name, weight: p.unit, price: p.price, categoryId: p.categoryId, category: names.get(p.categoryId) };
        }).filter(Boolean).map((r, i) => Object.assign({}, r, { sno: i + 1 }));
      } else rows = rows.map((r, i) => Object.assign({}, r, { sno: i + 1 }));
      const fields = Object.assign({}, order.fields, { date: UI.date(order.fields.date), discharge: UI.date(order.fields.discharge) });
      return {
        website: s.website, contacts: s.contacts, fit: s.fit, isSample: data.isSample, fields, rows,
        footer: `${order.id}   |   Items: ${order.items.reduce((n, i) => n + i.qty, 0)}   |   Total: ${order.total}rs`
      };
    }
  };
  window.Orders = Orders;
})();
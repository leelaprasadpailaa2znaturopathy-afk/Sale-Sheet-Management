/* JSON import / export.
   Accepted layouts:
     A) { "categories": [ { "name": "...", "products": [ {...} ] } ] }   (or a top-level array of those)
     B) { "categories": [ "..." | {id,name} ], "products": [ { "category": "..." | "categoryId": "..." } ] }
     C) [ { "category": "...", ... } ]
     D) { "Category name": [ {...} ], "Another": [ ... ] }
   Export writes the same layout and field names that were imported. */
(function () {
  const ALIASES = {
    id: ["id", "productId", "product_id", "ID"],
    name: ["name", "productName", "product_name", "Product Name", "ProductName", "title", "item", "itemName", "item_name", "Name", "product"],
    code: ["code", "productCode", "product_code", "Product Code", "sku", "SKU", "Code", "itemCode", "item_code"],
    price: ["price", "salePrice", "sale_price", "sellingPrice", "selling_price", "rate", "mrp", "MRP", "Price", "Rate", "amount"],
    unit: ["unit", "size", "weight", "packSize", "pack_size", "quantity", "qty", "Unit", "Size", "Weight"],
    status: ["status", "Status"],
    category: ["category", "categoryName", "category_name", "Category"],
    categoryId: ["categoryId", "category_id"],
    catName: ["name", "categoryName", "category_name", "category", "title", "Category", "Name"],
    catItems: ["products", "items", "Products", "Items"]
  };
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const key = (o, field) => ALIASES[field].find(k => Object.prototype.hasOwnProperty.call(o, k));
  const toPrice = v => {
    if (typeof v === "number") return v;
    const s = String(v ?? "").replace(/₹|rs\.?|inr|,|\/-|\s/gi, "");
    return s === "" ? NaN : Number(s);
  };
  const without = (o, k) => { const c = Object.assign({}, o); delete c[k]; return c; };

  const JsonManager = {
    parse(json) {
      const errors = [], data = { categories: [], products: [], meta: {} };
      const meta = data.meta;
      const catByKey = new Map(), catIds = new Set();

      const addCategory = (name, id, raw = {}) => {
        const n = String(name ?? "").trim();
        if (!n) { errors.push("A category has no name."); return null; }
        const found = catByKey.get(n.toLowerCase());
        if (found) return found;
        let cid = String(id ?? "").trim();
        if (cid && catIds.has(cid)) { errors.push(`Duplicate category ID "${cid}".`); cid = ""; }
        for (let i = data.categories.length + 1; !cid || catIds.has(cid); i++) cid = "C" + String(i).padStart(4, "0");
        const cat = { id: cid, name: n, raw };
        catIds.add(cid); catByKey.set(n.toLowerCase(), cat); data.categories.push(cat);
        return cat;
      };

      const pending = [];
      const grouped = list => list.every(c => isObj(c) && key(c, "catItems") && Array.isArray(c[key(c, "catItems")]));
      const addGroups = list => list.forEach(c => {
        const itemsKey = key(c, "catItems"), nameKey = ALIASES.catName.find(k => k !== itemsKey && k in c);
        meta.catNameKey ||= nameKey; meta.itemsKey ||= itemsKey;
        const cat = addCategory(c[nameKey], c.id, without(c, itemsKey));
        if (cat) c[itemsKey].forEach(raw => pending.push({ raw, cat }));
      });

      if (Array.isArray(json) && json.length && grouped(json)) { meta.shape = "groupArray"; addGroups(json); }
      else if (Array.isArray(json)) { meta.shape = "flatArray"; json.forEach(raw => pending.push({ raw })); }
      else if (isObj(json) && Array.isArray(json.categories) && grouped(json.categories) && !Array.isArray(json.products)) {
        meta.shape = "grouped"; meta.root = without(json, "categories"); addGroups(json.categories);
      } else if (isObj(json) && Array.isArray(json.products)) {
        meta.shape = "flat"; meta.root = without(without(json, "products"), "categories");
        if (Array.isArray(json.categories)) {
          meta.catList = json.categories.some(isObj) ? "objects" : "strings";
          json.categories.forEach(c => isObj(c)
            ? (meta.catNameKey ||= key(c, "catName"), addCategory(c[key(c, "catName")], c.id, c))
            : addCategory(c));
        }
        json.products.forEach(raw => pending.push({ raw }));
      } else if (isObj(json) && Object.values(json).some(Array.isArray)) {
        meta.shape = "map"; meta.root = {};
        Object.entries(json).forEach(([name, list]) => {
          if (!Array.isArray(list)) { meta.root[name] = list; return; }
          const cat = addCategory(name);
          if (cat) list.forEach(raw => pending.push({ raw, cat }));
        });
      } else {
        errors.push("Unrecognised layout. Expected categories with products, or a list of products.");
      }

      const ids = new Map(), noId = [];
      pending.forEach(({ raw, cat }, i) => {
        const where = `Product ${i + 1}`;
        if (!isObj(raw)) return errors.push(`${where} is not an object.`);
        const keys = {};
        ["id", "name", "code", "price", "unit", "status", "category", "categoryId"].forEach(f => { const k = key(raw, f); if (k) keys[f] = k; });
        const val = f => (keys[f] ? raw[keys[f]] : undefined);
        const name = String(val("name") ?? "").trim();
        const label = name ? `${where} (${name})` : where;
        if (!name) errors.push(`${where} has no name.`);
        const price = toPrice(val("price"));
        if (!Number.isFinite(price) || price < 0) errors.push(`${label} has a missing or invalid price.`);
        if (!cat) {
          const cid = val("categoryId"), cname = val("category");
          cat = data.categories.find(c => cid !== undefined && c.id === String(cid));
          if (!cat && String(cname ?? "").trim()) cat = data.categories.find(c => c.id === String(cname)) || addCategory(cname);
          if (!cat) return errors.push(`${label} has no matching category.`);
        }
        const product = {
          id: String(val("id") ?? "").trim(), name, code: String(val("code") ?? "").trim(), price,
          unit: UI.formatWeight(val("unit")),
          status: String(val("status") ?? "").toLowerCase() === "inactive" ? "Inactive" : "Active",
          categoryId: cat.id, raw, keys
        };
        if (product.id) {
          if (ids.has(product.id)) errors.push(`Duplicate product ID "${product.id}" (${ids.get(product.id)} and ${name}).`);
          ids.set(product.id, name);
        } else noId.push(product);
        data.products.push(product);
        ["name", "code", "price", "unit", "status", "category", "categoryId", "id"].forEach(f => {
          if (keys[f]) (meta.keys ||= {})[f] ||= keys[f];
        });
      });
      let n = 1;
      noId.forEach(p => { while (ids.has("P" + String(n).padStart(4, "0"))) n++; p.id = "P" + String(n).padStart(4, "0"); ids.set(p.id, p.name); });
      if (!data.products.length && !errors.length) errors.push("The file contains no products.");
      data.isSample = !!(isObj(json) && json.isSample);
      return { data, errors };
    },

    build(data) {
      const meta = data.meta || {}, nested = ["grouped", "groupArray", "map"].includes(meta.shape);
      const catName = new Map(data.categories.map(c => [c.id, c.name]));
      const item = p => {
        const out = Object.assign({}, p.raw);
        const keys = Object.assign({}, meta.keys, p.keys);
        const write = (field, value, same, optional) => {
          const k = keys[field] || field;
          if (k in out && same(out[k])) return;               // unchanged: keep the original formatting
          if (!(k in out) && optional) return;
          out[k] = value;
        };
        const text = v => value => String(value ?? "").trim() === v;
        write("id", p.id, text(p.id));
        write("name", p.name, text(p.name));
        write("code", p.code, text(p.code), !p.code);
        write("price", p.price, v => toPrice(v) === p.price);
        write("unit", p.unit, text(p.unit), !p.unit);
        write("status", p.status, v => (String(v).toLowerCase() === "inactive") === (p.status === "Inactive"), p.status === "Active");
        if (!nested) {
          if (keys.categoryId) write("categoryId", p.categoryId, text(p.categoryId));
          if (keys.category || !keys.categoryId) {
            const k = keys.category || "category";
            if (!(out[k] === p.categoryId)) out[k] = catName.get(p.categoryId);
          }
        } else {
          if (keys.category) out[keys.category] = catName.get(p.categoryId);
          if (keys.categoryId) out[keys.categoryId] = p.categoryId;
        }
        return out;
      };
      const of = c => data.products.filter(p => p.categoryId === c.id).map(item);
      const group = c => {
        const o = Object.assign({}, c.raw);
        if (!c.raw.id) o.id = c.id;
        o[meta.catNameKey || "name"] = c.name;
        o[meta.itemsKey || "products"] = of(c);
        return o;
      };
      const root = Object.assign({}, meta.root);
      if (!data.isSample) { delete root.isSample; delete root.note; }
      switch (meta.shape) {
        case "groupArray": return data.categories.map(group);
        case "map": return Object.assign(root, Object.fromEntries(data.categories.map(c => [c.name, of(c)])));
        case "flatArray": return Products.ordered(data).map(item);
        case "flat": {
          if (meta.catList === "strings") root.categories = data.categories.map(c => c.name);
          else root.categories = data.categories.map(c => Object.assign({}, c.raw, { id: c.id, [meta.catNameKey || "name"]: c.name }));
          root.products = Products.ordered(data).map(item);
          return root;
        }
        default: return Object.assign(root, { categories: data.categories.map(group) });
      }
    },

    exportFile() {
      Auth.assertAdmin();
      const data = Store.data();
      UI.download(`products-${UI.today()}.json`, JSON.stringify(this.build(data), null, 2), "application/json");
      const emptyLost = data.meta?.shape === "flatArray" && data.categories.some(c => !data.products.some(p => p.categoryId === c.id));
      UI.toast(emptyLost ? "JSON exported. Empty categories are not stored in this file layout." : "JSON exported to your downloads.");
    },

    backup() {
      const current = Store.data();
      if (!current || !current.products?.length) return;
      try {
        Store.remove(Store.KEYS.backup);
        localStorage.setItem(Store.KEYS.backup, JSON.stringify({
          at: new Date().toISOString(), data: current,
          selection: Store.get(Store.KEYS.selection, []), sale: Store.get(Store.KEYS.sale)
        }));
      } catch (e) {
        Store.remove(Store.KEYS.backup);
      }
    },

    wipeAll() {
      Auth.assertAdmin();
      [Store.KEYS.backup, Store.KEYS.selection, Store.KEYS.sale, Store.KEYS.history].forEach(k => Store.remove(k));
      Store.saveData({ categories: [], products: [], wiped: true });
      try { sessionStorage.removeItem("orderDraft"); } catch (e) { /* optional */ }
    },

    async importText(text, sourceName = "Pasted JSON") {
      Auth.assertAdmin();
      if (!String(text ?? "").trim()) {
        UI.toast("Paste JSON data first.", "error");
        return false;
      }
      let parsed;
      try { parsed = this.parse(JSON.parse(String(text).replace(/^\uFEFF/, ""))); }
      catch (e) { parsed = { errors: ["This is not a valid JSON file. " + e.message] }; }
      if (parsed.errors.length) {
        await UI.modal({
          title: "Import stopped: fix these first", confirm: "OK",
          body: `<p>Nothing was changed. ${parsed.errors.length} problem(s) found.</p><ul>${parsed.errors.slice(0, 15).map(e => `<li class="error">${UI.esc(e)}</li>`).join("")}</ul>`
        });
        return false;
      }
      const d = parsed.data;
      const ok = await UI.confirm("Replace product data?",
        `The file has ${d.products.length} products in ${d.categories.length} categories. It will replace the current data. A backup of the current data is kept first. The sale selection will be cleared.`,
        "Replace data");
      if (!ok) return false;
      this.backup();
      Store.saveData(d);
      Store.set(Store.KEYS.selection, []);
      Store.remove(Store.KEYS.sale);
      History_.add(History_.entry("imported", "-", null, { name: `${sourceName}: ${d.products.length} products, ${d.categories.length} categories` }));
      return true;
    },

    async importFile(file) {
      Auth.assertAdmin();
      if (!file) return false;
      return this.importText(await file.text(), file.name);
    },

    /* Swap the working copy with the backup, so a restore can itself be undone. */
    restoreBackup() {
      Auth.assertAdmin();
      const b = Store.get(Store.KEYS.backup);
      if (!b) throw new Error("There is no backup yet.");
      this.backup();
      Store.saveData(b.data);
      Store.set(Store.KEYS.selection, b.selection || []);
      if (b.sale) Store.set(Store.KEYS.sale, b.sale); else Store.remove(Store.KEYS.sale);
      History_.add(History_.entry("imported", "-", null, { name: "Backup restored from " + UI.dateTime(b.at) }));
    }
  };

  window.JsonManager = JsonManager;
})();

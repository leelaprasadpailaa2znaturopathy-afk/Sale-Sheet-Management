/* Local Storage access, data loading and shared UI helpers. */
(function () {
  const KEYS = {
    products: "productsData", selection: "saleSelection", sale: "currentSale",
    history: "productHistory", session: "userSession", settings: "appSettings", backup: "productsBackup"
  };

  const Store = {
    KEYS,
    get(key, fallback = null) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { console.error("Could not read " + key, e); return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) {
        UI.toast("Could not save. Browser storage is full or blocked. Export your JSON now.", "error");
        throw e;
      }
    },
    remove(key) { localStorage.removeItem(key); },
    data() { return this.get(KEYS.products); },
    saveData(d) { d.updatedAt = new Date().toISOString(); this.set(KEYS.products, d); },
    settings() { return Object.assign({ website: "www.thegoodhealth.co.in", contacts: "99669 88888 , 83309 77777", fit: "auto", logo: "logo" }, this.get(KEYS.settings, {})); },
    saveSettings(patch) { this.set(KEYS.settings, Object.assign(this.settings(), patch)); },

    /* First run: copy the master JSON into the working copy. Never writes to the file itself. */
    async ensureData() {
      const current = this.data();
      if (current && !current.isSample) {
        let changed = false;
        if (Array.isArray(current.products)) {
          current.products.forEach(p => {
            const formatted = UI.formatWeight(p.unit);
            if (formatted !== (p.unit ?? "")) {
              p.unit = formatted;
              changed = true;
            }
          });
        }
        if (changed) this.saveData(current);
        return current;
      }
      try {
        const res = await fetch("data/products.json", { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const parsed = window.JsonManager.parse(await res.json());
        if (parsed.errors.length) throw new Error(parsed.errors.slice(0, 3).join(" "));
        if (current) {
          if (parsed.data.isSample) return current;
          /* An earlier version loaded sample data: back it up and switch to the real products. */
          this.set(KEYS.backup, { at: new Date().toISOString(), data: current, selection: [], sale: null });
          [KEYS.selection, KEYS.sale, KEYS.history].forEach(k => this.remove(k));
        }
        this.saveData(parsed.data);
        return parsed.data;
      } catch (e) {
        console.error(e);
        this.loadError = e.message;
        return current;
      }
    }
  };

  const ICONS = {
    home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/>',
    check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
    sheet: '<path d="M6 2h9l5 5v15H6zM14 2v6h6M9 13h7M9 17h7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    data: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    logout: '<path d="M10 4H4v16h6M14 8l4 4-4 4M9 12h9"/>',
    edit: '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    leaf: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>',
    sprout: '<path d="M12 21V9M12 13C7 13 5 10 5 6c5 0 7 3 7 7zM12 11c0-5 3-7 7-7 0 5-3 7-7 7z"/>',
    flask: '<path d="M9 3h6M10 3v6L4 20h16L14 9V3"/>',
    shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8 12l3 3 5-6"/>'
  };

  const UI = {
    esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); },
    icon(name) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`; },
    $(sel, root = document) { return root.querySelector(sel); },
    $$(sel, root = document) { return [...root.querySelectorAll(sel)]; },
    price(n) { return Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    dateTime(iso) { return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); },
    date(ymd) { return ymd ? new Date(ymd + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : ""; },
    today() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); },
    toast(text, type = "success") {
      let box = this.$(".toasts");
      if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); document.body.append(box); }
      const el = document.createElement("div");
      el.className = "msg " + type; el.textContent = text; box.append(el);
      setTimeout(() => el.remove(), type === "error" ? 7000 : 3500);
    },
    /* Modal form. onSubmit returns false (or an error string) to keep it open. Resolves true if submitted. */
    modal({ title, body, confirm = "Save", danger = false, onSubmit }) {
      return new Promise(resolve => {
        const d = document.createElement("dialog");
        d.innerHTML = `<form method="dialog" novalidate><h2>${this.esc(title)}</h2><div class="stack">${body}</div>
          <p class="error" role="alert"></p><div class="dialog-actions">
          <button type="button" class="btn" data-cancel>Cancel</button>
          <button type="submit" class="btn ${danger ? "danger" : "primary"}">${this.esc(confirm)}</button></div></form>`;
        let ok = false;
        d.querySelector("[data-cancel]").onclick = () => d.close();
        d.querySelector("form").onsubmit = e => {
          e.preventDefault();
          try {
            const r = onSubmit ? onSubmit(d.querySelector("form")) : true;
            if (typeof r === "string") { d.querySelector("[role=alert]").textContent = r; return; }
            if (r === false) return;
            ok = true; d.close();
          } catch (err) { d.querySelector("[role=alert]").textContent = err.message; }
        };
        d.onclose = () => { d.remove(); resolve(ok); };
        document.body.append(d); d.showModal();
      });
    },
    confirm(title, text, confirm = "Confirm", danger = false) {
      return this.modal({ title, body: `<p>${this.esc(text)}</p>`, confirm, danger });
    },
    normalizeUnitToken(val, rawUnit) {
      const u = String(rawUnit || "").toLowerCase();
      if (u.startsWith("kg") || u.startsWith("kilogram")) return `${val} kg`;
      if (u.startsWith("ml")) return `${val} ml`;
      if (u === "l" || u.startsWith("ltr") || u.startsWith("lit")) return `${val} l`;
      return `${val} g`;
    },
    extractWeight(v) {
      if (v === null || v === undefined) return "";
      if (typeof v === "number") {
        if (!Number.isFinite(v)) return "";
        return v >= 1 ? `${v} kg` : `${Math.round(v * 1000)} g`;
      }
      const s = String(v).trim();
      if (!s) return "";
      if (/^\d+(?:\.\d+)?$/.test(s)) {
        const num = Number(s);
        return num >= 1 ? `${num} kg` : `${Math.round(num * 1000)} g`;
      }
      const leadUnit = s.match(/^(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|gm|gms|grams?|ml|l|ltr|litres?|liters?)(?=[\s._\-A-Za-z]|$)/i);
      if (leadUnit) return this.normalizeUnitToken(Number(leadUnit[1]), leadUnit[2]);
      const leadDot = s.match(/^(\d+(?:\.\d+)?)\.(?=[A-Za-z])/);
      if (leadDot) {
        const num = Number(leadDot[1]);
        return num >= 10 ? `${num} g` : `${num} kg`;
      }
      const anywhere = s.match(/(?:^|[\s._\-])(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|gm|gms|grams?|ml|l|ltr|litres?|liters?)(?=$|[\s._\-])/i);
      if (anywhere) return this.normalizeUnitToken(Number(anywhere[1]), anywhere[2]);
      return "";
    },
    formatWeight(v) {
      const extracted = this.extractWeight(v);
      if (extracted) return extracted;
      if (v === null || v === undefined) return "";
      return String(v).trim();
    },
    download(filename, content, type) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([content], { type }));
      a.download = filename; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };

  window.Store = Store;
  window.UI = UI;
})();

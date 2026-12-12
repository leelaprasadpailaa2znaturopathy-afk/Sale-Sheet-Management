/* Customer screen: see the sale sheet products, fill quantities, submit. No login. */
(async function () {
  const DRAFT = "orderDraft", main = document.querySelector(".shop");
  /* The draft lives in this tab only, so a refresh does not lose it. */
  const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)) || {}; } catch (e) { return {}; } };
  const writeDraft = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify(state)); } catch (e) { /* optional */ } };
  const clearDraft = () => { try { sessionStorage.removeItem(DRAFT); } catch (e) { /* optional */ } };
  let state, done = false;
  const reset = () => { state = { fields: { date: UI.today() }, qty: {} }; };
  reset(); Object.assign(state, readDraft());

  /* Opening the customer screen ends any staff session on this device. */
  Store.remove(Store.KEYS.session);
  if (!await Store.ensureData()) {
    main.innerHTML = '<div class="msg error">Products could not load. Please ask our staff for help.</div>';
    return;
  }

  const TYPES = { date: "date", discharge: "date", mobile: "tel", email: "email" };
  const AUTO = { customer: "off", mobile: "off", email: "off" };
  const REQUIRED = ["date", "customer", "mobile"];
  const money = n => "₹" + UI.price(n);
  let rows = [], query = "", category = "";

  const control = r => {
    const q = state.qty[r.id] || 0, name = UI.esc(r.name);
    if (!q) return `<button type="button" class="btn sm" data-step="1" aria-label="Add ${name}">Add</button>`;
    return `<span class="stepper"><button type="button" data-step="-1" aria-label="Reduce ${name}">−</button>
      <input type="number" inputmode="numeric" min="0" max="${Orders.MAX_QTY}" value="${q}" aria-label="Quantity of ${name}">
      <button type="button" data-step="1" aria-label="Increase ${name}">+</button></span>`;
  };
  const chosen = () => rows.filter(r => state.qty[r.id]).map(r => Object.assign({ qty: state.qty[r.id] }, r));

  function summary() {
    const items = chosen(), units = items.reduce((n, i) => n + i.qty, 0);
    UI.$("#count").textContent = items.length ? `${items.length} product(s), quantity ${units}` : "No products added yet";
    UI.$("#total").textContent = money(Orders.total(items));
    UI.$("#review").disabled = !items.length;
  }

  function list() {
    const q = query.trim().toLowerCase();
    const shown = rows.filter(r => (!category || r.categoryId === category) && (!q || `${r.name} ${r.category}`.toLowerCase().includes(q)) &&
      (!UI.$("#mine").checked || state.qty[r.id]));
    let last = null;
    UI.$("#list").innerHTML = shown.map(r => {
      const head = r.categoryId !== last ? `<li class="group">${UI.esc(r.category)}</li>` : "";
      last = r.categoryId;
      return `${head}<li class="item ${state.qty[r.id] ? "added" : ""}" data-id="${UI.esc(r.id)}">
        <span class="sno">${r.sno}</span><span class="name"><strong>${UI.esc(r.name)}</strong><small>${UI.esc(r.weight)}</small></span>
        <span class="price">${money(r.price)}</span><span class="qty">${control(r)}</span></li>`;
    }).join("") || '<li class="empty">No products to show. Try another search or category.</li>';
  }

  function setQty(id, value, redraw = true) {
    const q = Orders.cleanQty(value);
    if (q) state.qty[id] = q; else delete state.qty[id];
    writeDraft();
    if (redraw) {
      const li = UI.$(`.item[data-id="${CSS.escape(id)}"]`);
      if (li) { li.classList.toggle("added", !!q); UI.$(".qty", li).innerHTML = control(rows.find(r => r.id === id)); }
    }
    summary();
  }

  function showErrors(errors) {
    UI.$$("[data-error]").forEach(el => {
      const msg = errors[el.dataset.error] || "";
      el.textContent = msg;
      UI.$(`#details [name="${el.dataset.error}"]`).setAttribute("aria-invalid", String(!!msg));
    });
  }

  async function review() {
    const errors = Orders.validate(state.fields);
    showErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) { UI.$(`#details [name="${first}"]`).focus(); UI.toast("Please check your details.", "error"); return; }
    const items = chosen();
    let order;
    const ok = await UI.modal({
      title: "Check your order", confirm: "Submit order",
      body: `<ul class="review">${items.map(i => `<li><span>${UI.esc(i.name)} <small>${UI.esc(i.weight)}</small><br><small>${i.qty} × ${money(i.price)}</small></span><strong>${money(i.price * i.qty)}</strong></li>`).join("")}
        <li class="sum"><span>Total</span><strong>${money(Orders.total(items))}</strong></li></ul>`,
      onSubmit: () => { order = Orders.create(state.fields, state.qty); }
    });
    if (ok) thanks(order);
  }

  function thanks(order) {
    done = true; clearDraft(); reset();
    main.innerHTML = `<section class="card stack thanks"><h1>Thank you</h1>
      <div class="msg success">Your order ${UI.esc(order.id)} is saved. Please tell our staff.</div>
      <p>${order.items.length} product(s). Total <strong>${money(order.total)}</strong></p>
      <div class="row"><button type="button" class="btn primary" id="new">Start a new order</button></div></section>`;
    UI.$("#new").onclick = () => { done = false; render(); scrollTo(0, 0); };
    scrollTo(0, 0);
  }

  function render() {
    rows = Orders.offered();
    if (!rows.length) {
      main.innerHTML = '<div class="card muted stack"><h2>No sale sheet is ready</h2><p>Please ask our staff. (Admin: select products, then press Save sale sheet.)</p></div>';
      return;
    }
    Object.keys(state.qty).forEach(id => { if (!rows.some(r => r.id === id)) delete state.qty[id]; });
    const cats = [...new Map(rows.map(r => [r.categoryId, r.category]))];
    main.innerHTML = `
      <h1>Place your order</h1>
      <form class="card" id="details" novalidate><h2>Your details</h2><div class="detail-grid">
        ${SheetLayout.FIELDS.map(([k, label]) => `<label class="field">${label}${REQUIRED.includes(k) ? " *" : ""}
          <input type="${TYPES[k] || "text"}" name="${k}" maxlength="80" autocomplete="${AUTO[k] || "off"}" value="${UI.esc(state.fields[k] || "")}">
          <span class="error" data-error="${k}"></span></label>`).join("")}</div></form>
      <section class="stack"><h2>Products</h2>
        <div class="row filters"><input class="grow" type="search" id="q" placeholder="Search products" aria-label="Search products" value="${UI.esc(query)}">
          <select id="cat" aria-label="Category"><option value="">All categories</option>${cats.map(([id, n]) => `<option value="${UI.esc(id)}" ${id === category ? "selected" : ""}>${UI.esc(n)}</option>`).join("")}</select>
          <label class="row"><input type="checkbox" id="mine">Show only my items</label></div>
        <ul class="items" id="list"></ul></section>
      <div class="order-bar"><span><small id="count" role="status"></small><strong id="total"></strong></span>
        <button type="button" class="btn primary" id="review">Review and submit</button></div>`;

    const form = UI.$("#details");
    form.oninput = e => { state.fields[e.target.name] = e.target.value; writeDraft(); };
    form.onsubmit = e => e.preventDefault();
    UI.$("#q").oninput = e => { query = e.target.value; list(); };
    UI.$("#cat").onchange = e => { category = e.target.value; list(); };
    UI.$("#mine").onchange = list;
    UI.$("#list").onclick = e => {
      const b = e.target.closest("[data-step]");
      if (!b) return;
      const id = b.closest(".item").dataset.id, step = Number(b.dataset.step);
      setQty(id, (state.qty[id] || 0) + step);
      const li = UI.$(`.item[data-id="${CSS.escape(id)}"]`);
      (li?.querySelector(`[data-step="${step}"]`) || li?.querySelector("[data-step]"))?.focus({ preventScroll: true });
    };
    /* Typing: update totals as you go, tidy the box when you leave it. */
    UI.$("#list").oninput = e => { if (e.target.value !== "") setQty(e.target.closest(".item").dataset.id, e.target.value, false); };
    UI.$("#list").onchange = e => setQty(e.target.closest(".item").dataset.id, e.target.value);
    UI.$("#review").onclick = review;
    list(); summary();
  }

  render();
  window.addEventListener("storage", e => {
    if (!done && [Store.KEYS.sale, Store.KEYS.products].includes(e.key) && !document.querySelector("dialog")) render();
  });
})();

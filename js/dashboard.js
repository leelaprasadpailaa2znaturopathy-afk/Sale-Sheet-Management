App.start("dashboard", session => {
  const data = Store.data(), admin = session.role === "admin", saved = Sale.saved();
  const selected = admin ? Sale.selection(data).size : (saved ? Sale.items(saved.items, data).length : 0);
  const stat = (href, value, label) => `<a class="card muted link stat" href="${href}"><strong>${value}</strong>${label}</a>`;
  const btn = (href, icon, label, primary) => `<a class="btn ${primary ? "primary" : ""}" href="${href}">${UI.icon(icon)}${label}</a>`;
  const words = { added: "Product added", updated: "Product updated", deleted: "Product deleted", restored: "Product restored", imported: "Data replaced" };
  const feed = History_.all().slice(0, 6).map(h => ({ at: h.at, text: `${words[h.type]}: ${(h.after || h.before).name}` }));
  if (saved) feed.push({ at: saved.savedAt, text: `Sale sheet saved: ${saved.items.length} products` });
  feed.sort((a, b) => b.at.localeCompare(a.at));

  UI.$(".main").innerHTML = `
    <div class="page-head"><h1>Dashboard</h1><span class="badge">${UI.esc(session.name)}</span></div>
    ${data.isSample ? `<div class="msg error"><strong>Sample data loaded.</strong> Names and prices are placeholders. ${admin ? '<a href="data.html">Import your products.json</a>' : "Ask your admin to import the real file."}</div>` : ""}
    <form class="row" action="products.html" role="search">
      <input class="grow" type="search" name="q" placeholder="Search by product name, code or category" aria-label="Search products">
      <button class="btn">Search</button>
    </form>
    <div class="stats">
      ${stat("products.html", data.products.length, "Total products")}
      ${stat(admin ? "categories.html" : "products.html", data.categories.length, "Total categories")}
      ${stat(admin ? "selection.html" : "preview.html", selected, admin ? "Selected products" : "Products on sale sheet")}
    </div>
    <div class="two-col">
      <section class="card stack"><h2>Quick actions</h2><div class="actions-list">
        ${admin ? btn("selection.html", "check", "Select products for sale", true) + btn("products.html", "box", "Manage products") +
                  btn("categories.html", "layers", "Manage categories") + btn("preview.html", "sheet", "View sale sheet") +
                  `<button type="button" class="btn" id="export">${UI.icon("data")}Export JSON</button>`
                : btn("preview.html", "sheet", "View sale sheet", true) + btn("products.html", "box", "Browse products")}
      </div></section>
      ${admin ? `<section class="card"><h2>Recent activity</h2>${feed.length
        ? `<ul class="feed">${feed.slice(0, 6).map(f => `<li>${UI.esc(f.text)}<br><small>${UI.dateTime(f.at)}</small></li>`).join("")}</ul>`
        : '<p class="empty">No changes yet.</p>'}</section>` : ""}
    </div>`;
  const exp = UI.$("#export");
  if (exp) exp.onclick = () => JsonManager.exportFile();
});

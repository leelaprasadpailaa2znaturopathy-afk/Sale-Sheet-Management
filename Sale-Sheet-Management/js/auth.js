/* Shared app bootstrap and sidebar. No authentication. */
(function () {
  const Auth = {
    session() { return { username: "user", role: "admin", name: "User" }; },
    isAdmin() { return true; },
    assertAdmin() { /* no-op: no authentication */ },
    login() { return true; },
    logout() {}
  };

  const NAV = [
    ["dashboard", "Dashboard", "home", false],
    ["products", "Products", "box", false],
    ["categories", "Categories", "layers", false],
    ["selection", "Selection", "check", false],
    ["preview", "Sale Sheet", "sheet", false],
    ["history", "History", "clock", false],
    ["data", "Import / Export", "data", false],
    ["excel", "Excel to JSON", "data", false]
  ];

  const App = {
    async start(page, render) {
      document.querySelector(".sidebar").innerHTML = `
        <div class="brand"><img src="assets/logo-light.png" alt="The Good Health"></div>
        <nav class="nav" aria-label="Main">
          ${NAV.map(([id, label, icon]) =>
            `<a href="${id}.html" ${id === page ? 'aria-current="page"' : ""}>${UI.icon(icon)}${label}</a>`).join("")}
          <span class="spacer"></span>
          <a href="order.html">${UI.icon("edit")}Customer screen</a>
        </nav>`;

      const main = document.querySelector(".main");
      const data = await Store.ensureData();
      if (!data) {
        main.innerHTML = `<h1>Products could not load</h1>
          <div class="msg error">Open the app through VS Code Live Server (or any local web server), or choose your products.json below. Detail: ${UI.esc(Store.loadError)}</div>
          <label class="field">products.json<input type="file" id="first-file" accept=".json,application/json"></label>`;
        const f = document.getElementById("first-file");
        if (f) f.onchange = async () => { if (await JsonManager.importFile(f.files[0])) location.reload(); };
        return;
      }
      render({ username: "user", role: "admin", name: "User" });
      window.addEventListener("storage", e => {
        if (Store.data() && !document.querySelector("dialog")) render({ username: "user", role: "admin", name: "User" });
      });
    }
  };

  window.Auth = Auth;
  window.App = App;
})();
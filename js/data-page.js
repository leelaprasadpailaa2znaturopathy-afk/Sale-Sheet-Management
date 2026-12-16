App.start("data", function render(session) {
  const data = Store.data(), backup = Store.get(Store.KEYS.backup);
  UI.$(".main").innerHTML = `
    <div class="page-head"><h1>Import and Export</h1></div>
    ${data.isSample ? '<div class="msg error">Sample data is loaded. Import your real products.json below.</div>' : ""}
    <div class="msg">Current data: <strong>${data.products.length} products, ${data.categories.length} categories</strong>. Saved in this browser only.</div>
    <div class="two-col">
      <section class="card stack"><h2>Export JSON</h2><p>Download the latest product data. Share this file to update other computers.</p>
        <div><button type="button" class="btn primary" id="export">Export JSON</button></div></section>
      <section class="card stack"><h2>Import JSON</h2><p>The file is checked first. A backup is kept before anything is replaced.</p>
        <label class="field">Choose a .json file<input type="file" id="file" accept=".json,application/json"></label>
        <label class="field">Or paste JSON<textarea id="paste-json" rows="5" placeholder="Paste JSON here..." style="font:400 13px monospace;color:var(--text-primary);background:var(--surface-page);border:1px solid var(--brand-palm-leaf);border-radius:var(--radius-field);padding:var(--space-2) var(--space-3);width:100%;resize:vertical;"></textarea></label>
        <div><button type="button" class="btn primary" id="import-paste">Import pasted JSON</button></div></section>
      <section class="card stack"><h2>Restore backup</h2>
        <p>${backup ? `Backup from ${UI.dateTime(backup.at)}: ${backup.data.products.length} products.` : "No backup yet. One is made before each import or reload."}</p>
        <div><button type="button" class="btn" id="restore" ${backup ? "" : "disabled"}>Restore backup</button></div></section>
      <section class="card stack"><h2>Reload master file</h2><p>Replace the working copy with <code>data/products.json</code>.</p>
        <div><button type="button" class="btn danger" id="reload">Reload master file</button></div></section>
      <section class="card stack"><h2>Wipe all data</h2><p>Clear all products, categories, selections, sale sheet, history and backup from this browser before importing fresh JSON.</p>
        <div><button type="button" class="btn danger" id="wipe" ${data.products.length || data.categories.length || backup ? "" : "disabled"}>Wipe all data</button></div></section>
    </div>`;
  UI.$("#export").onclick = () => JsonManager.exportFile();
  UI.$("#file").onchange = async e => {
    const done = await JsonManager.importFile(e.target.files[0]);
    e.target.value = "";
    if (done) { UI.toast("Products imported."); render(session); }
  };
  UI.$("#import-paste").onclick = async () => {
    const done = await JsonManager.importText(UI.$("#paste-json").value, "Pasted JSON");
    if (done) { UI.toast("Products imported."); render(session); }
  };
  UI.$("#restore").onclick = async () => {
    if (await UI.confirm("Restore backup?", "The current data is swapped with the backup, so you can switch back.", "Restore")) {
      JsonManager.restoreBackup(); UI.toast("Backup restored."); render(session);
    }
  };
  UI.$("#reload").onclick = async () => {
    try {
      const res = await fetch("data/products.json", { cache: "no-store" });
      if (!res.ok) throw new Error("File not found.");
      const file = new File([await res.text()], "data/products.json");
      if (await JsonManager.importFile(file)) { UI.toast("Master file loaded."); render(session); }
    } catch (e) { UI.toast("Could not read the master file. Use Live Server, or Import JSON instead.", "error"); }
  };
  UI.$("#wipe").onclick = async () => {
    if (await UI.confirm("Wipe all product data?",
      "This permanently deletes all products, categories, selections, saved sale sheet, history, and backup from this browser. Export a JSON backup first if you need it.",
      "Wipe all data", true)) {
      JsonManager.wipeAll();
      UI.toast("All product data wiped.");
      render(session);
    }
  };
});

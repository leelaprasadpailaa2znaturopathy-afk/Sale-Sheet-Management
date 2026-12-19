(function () {
  const FIELD_ALIASES = {
    name: ["name", "productname", "product_name", "product name", "item", "itemname", "item_name", "title"],
    code: ["code", "productcode", "product_code", "sku", "itemcode", "item_code"],
    price: ["price", "saleprice", "sale_price", "sellingprice", "selling_price", "rate", "mrp", "amount"],
    unit: ["unit", "size", "weight", "packsize", "pack_size", "quantity", "qty", "internalreference", "internal_reference", "internal reference", "internalref", "internal_ref"],
    status: ["status"],
    category: ["category", "categoryname", "category_name", "category name"]
  };

  function normalizeHeader(value) {
    return String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function suggestedField(header) {
    const normalized = normalizeHeader(header);
    return Object.entries(FIELD_ALIASES).find(([, aliases]) =>
      aliases.some(alias => normalizeHeader(alias) === normalized))?.[0] || "";
  }

  function cleanPrice(v) {
    if (typeof v === "number") return v;
    const s = String(v ?? "").replace(/₹|rs\.?|inr|,|\/-|\s/gi, "").trim();
    return s === "" ? NaN : Number(s);
  }

  function parseExcel(data) {
    const workbook = XLSX.read(data, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return { error: "The Excel file does not contain a worksheet." };
    const ws = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    if (rows.length < 2) return { error: "No data rows found in the Excel file." };
    const header = rows[0].map(h => String(h ?? "").trim());
    const records = rows.slice(1).filter(row =>
      row.some(value => value !== null && value !== undefined && String(value).trim() !== ""));
    if (!records.length) return { error: "No data rows found in the Excel file." };
    return { header, records, sheetName };
  }

  App.start("excel", function render(session) {
    UI.$(".main").innerHTML = `
      <div class="page-head"><h1>Excel to JSON Converter</h1></div>
      <div class="two-col">
        <section class="card stack"><h2>1. Upload Excel File</h2>
          <p>Choose an .xlsx or .xls file. The first row should contain column headers.</p>
          <label class="field">Excel file<input type="file" id="file" accept=".xlsx,.xls,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
          <div class="msg" id="file-info" hidden></div>
        </section>
        <section class="card stack" id="preview-section" hidden><h2>2. Preview &amp; Map Columns</h2>
          <div class="table-wrap"><table><thead><tr><th>Excel Column</th><th>Maps To</th></tr></thead><tbody id="mapping"></tbody></table></div>
          <div class="row"><label class="field">Group by category?<input type="checkbox" id="groupByCat" checked></label>
          <button type="button" class="btn primary" id="convert">Convert to JSON</button></div>
        </section>
      </div>
      <section class="card stack" id="result-section" hidden>
        <div class="row" style="justify-content: space-between; align-items: center;">
          <h2>3. Download JSON</h2>
          <div class="row">
            <button type="button" class="btn" id="copy-json">Copy JSON</button>
            <button type="button" class="btn primary" id="download-json">Download JSON</button>
          </div>
        </div>
        <p>The converted JSON can be imported via <a href="data.html">Import / Export</a>.</p>
        <pre id="json-output"></pre>
      </section>`;

    let parsed = null, mapping = null, jsonOutput = null;

    UI.$("#file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.name.match(/\.(xlsx|xls)$/i)) {
        UI.toast("Please select an .xlsx or .xls file.", "error"); return;
      }
      const info = UI.$("#file-info");
      info.hidden = false;
      info.textContent = "Reading file...";
      info.className = "msg";
      try {
        const ab = await file.arrayBuffer();
        parsed = parseExcel(ab);
        if (parsed.error) { info.textContent = parsed.error; info.className = "msg error"; return; }
        info.textContent = `Loaded "${parsed.sheetName}": ${parsed.records.length} rows, ${parsed.header.length} columns.`;
        info.className = "msg success";
        UI.$("#preview-section").hidden = false;
        UI.$("#result-section").hidden = true;
        buildMapping(parsed.header);
      } catch (err) {
        info.textContent = "Could not read the file: " + err.message;
        info.className = "msg error";
      }
    };

    function buildMapping(header) {
      const tbody = UI.$("#mapping");
      mapping = {};
      const rows = header.map((col, i) => {
        const mapped = suggestedField(col);
        mapping[i] = mapped;
        return `<tr><td><strong>${UI.esc(col)}</strong></td>
          <td><select data-col="${i}"><option value="">Ignore</option>
            ${Object.keys(FIELD_ALIASES).map(f => `<option value="${f}" ${f === mapped ? "selected" : ""}>${f}</option>`).join("")}
          </select></td></tr>`;
      }).join("");
      tbody.innerHTML = rows;
      UI.$$("[data-col]").forEach(sel => {
        sel.onchange = e => { mapping[Number(e.target.dataset.col)] = e.target.value; };
      });
    }

    UI.$("#convert").onclick = () => {
      if (!parsed) return;
      if (!Object.values(mapping).includes("name") || !Object.values(mapping).includes("price")) {
        UI.toast("Map a column to both product name and price.", "error");
        return;
      }

      const groupByCat = UI.$("#groupByCat").checked;
      const out = { categories: [], products: [] };
      const catMap = new Map();
      let catIndex = 1;
      let skipped = 0;
      const unitCol = Object.keys(mapping).find(index => mapping[index] === "unit");
      const isInternalRef = unitCol !== undefined && /ref|internal/i.test(parsed.header[Number(unitCol)] || "");
      const getValue = (row, field) => {
        const column = Object.keys(mapping).find(index => mapping[index] === field &&
          row[index] !== null && row[index] !== undefined && String(row[index]).trim() !== "");
        return column === undefined ? undefined : row[Number(column)];
      };

      for (const row of parsed.records) {
        const name = getValue(row, "name");
        const price = cleanPrice(getValue(row, "price"));
        if (name === undefined || !String(name).trim() || !Number.isFinite(price) || price < 0) {
          skipped++;
          continue;
        }

        const code = getValue(row, "code");
        const unit = getValue(row, "unit");
        const status = getValue(row, "status");
        const category = getValue(row, "category");
        const categoryName = category ? String(category).trim() : "Uncategorized";
        let catId = catMap.get(categoryName);
        if (!catId) {
          catId = "C" + String(catIndex++).padStart(4, "0");
          catMap.set(categoryName, catId);
          out.categories.push({ id: catId, name: categoryName });
        }

        out.products.push({
          id: "P" + String(out.products.length + 1).padStart(4, "0"),
          name: String(name).trim(),
          code: String(code ?? "").trim(),
          price,
          unit: isInternalRef ? UI.extractWeight(unit) : UI.formatWeight(unit),
          status: String(status ?? "").trim() || "Active",
          categoryId: catId
        });
      }

      if (!out.products.length) { UI.toast("No valid products found. Check column mapping.", "error"); return; }

      const output = groupByCat
        ? { categories: out.categories.map(category => ({
          ...category,
          products: out.products.filter(product => product.categoryId === category.id)
        })) }
        : out;
      const json = JSON.stringify(output, null, 2);
      jsonOutput = json;
      UI.$("#json-output").textContent = json;
      UI.$("#result-section").hidden = false;
      const skippedMessage = skipped ? ` ${skipped} invalid or incomplete row(s) skipped.` : "";
      UI.toast(`Converted: ${out.products.length} products, ${out.categories.length} categories.${skippedMessage}`);
    };

    UI.$("#copy-json").onclick = async () => {
      if (!jsonOutput) return;
      try {
        await navigator.clipboard.writeText(jsonOutput);
        UI.toast("JSON copied to clipboard.");
      } catch {
        const ta = document.createElement("textarea");
        ta.value = jsonOutput;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        UI.toast(ok ? "JSON copied to clipboard." : "Could not copy JSON.", ok ? "success" : "error");
      }
    };

    UI.$("#download-json").onclick = () => {
      if (!jsonOutput) return;
      UI.download(`products-converted-${UI.today()}.json`, jsonOutput, "application/json");
    };
  });
})();
# Sale Sheet Management System

Static web app (HTML, CSS, vanilla JavaScript). No backend. Works offline.

## Run
1. Open this folder in VS Code.
2. Right-click `index.html` and choose **Open with Live Server**.
   (Or run `python -m http.server 8000` here and open http://localhost:8000)

Double-clicking the HTML files is not supported: browsers block reading `products.json` that way.

## Logins (change in `js/auth.js`)
| Role  | Username | Password |
|-------|----------|----------|
| Admin | admin    | admin123 |
| Staff | staff    | staff123 |

## Customer ordering
1. Admin: **Selection** > **Continue to preview** > **Save sale sheet**.
2. Click **Customer screen** (this logs you out) and hand the computer or tablet to the customer.
3. The customer fills in details, adds quantities and submits.
4. Log in and open **Customer Orders** to view, print or download the sheet with quantities filled in
   (first Quantity column; the second stays blank).

Orders are saved only in the browser where they were placed. Customers cannot order from their own
phones: that needs hosting and a server to receive orders, which Version 1 does not have.
Order data includes names and phone numbers and is not protected by the client-side login.

## Products
`data/products.json` holds the 151 products in 19 categories typed from the scanned paper sheet.
Check prices against your master list. Replace it any time with **Import / Export > Import JSON**.

Accepted layouts: categories with nested products; a list of products with a `category` field;
or `{ "Category": [products] }`. Common field names (name, productName, price, mrp, rate, code, sku,
unit, size) are recognised. Export keeps your layout and field names; products without an ID get one.

## Daily workflow (admin)
Selection > Continue to preview > Download PDF or Print.

## The printed sheet
A4 portrait: QR codes, logo, website and contact numbers; blank customer fields; two product
columns with S.No, Product Name, Weight, Price and two blank Quantity cells.
- **Automatic** uses one page when readable, otherwise two (print both sides). All 151 = 2 pages.
- **Force one page** shrinks rows; very large selections become too small to read comfortably.
- Layout: `js/sheet-layout.js`. Images: `assets/` and their copy in `js/vendor/sheet-assets.js`.
- The sheet logo was cut from the scan. QR codes were regenerated from the links in the scanned codes.
After product changes, **Export JSON** and keep the file as your backup.

## Limits
- Data lives in one browser on one computer. No automatic sync. Clearing browser data erases changes.
- Staff see the saved sale sheet only in the same browser; elsewhere, send them the PDF.
- Login and roles are client-side only. **Not secure authentication**; do not host this publicly.
- One backup slot; history keeps the latest 1000 changes.

## Design
Colours are defined only in `css/tokens.css`. Use token names everywhere else.
The five brand colours are exposed as `--brand-*` tokens. `assets/logo.png` and `logo-light.png`
(app screens) were cut from the design system image; replace them with original files.

Added to the suggested structure: `categories.html`, `history.html`, `data.html` and their page scripts.

Third party (bundled): jsPDF (MIT), jsPDF-AutoTable (MIT), Figtree font (SIL OFL).

/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : #filter-bar, #product-list
   - order.html   : #orderForm, #customerName, #contact, #items, #total, #note
   - admin.html   : #ordersTable tbody
   สคริปต์ตรวจจากว่ามี element ของหน้านั้นอยู่หรือไม่ ไม่ผูกกับชื่อไฟล์
   ========================================================================== */

const ORDER_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbxGmfdhyVxVIDX4Pb5k8b_UIOcbGrObTt4Nl-8X0eFmgK35F8FAR5yMGCbZQB2YBTLo/exec";

const ORDERS_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vSqUaepvW5xPuCC0qhf9LSzV-Lhf-0qiu4xKlCf1pS9jz2VIiz1niELG_aWpYUrpO2z2DgzFTgoleTl/pub?gid=0&single=true&output=csv";

const MOODS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "fresh", label: "Fresh" },
  { key: "sweet", label: "Sweet" },
  { key: "confident", label: "Confident" },
  { key: "romance", label: "Romance" },
];

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function formatNumber(value) {
  const n = Number(String(value).replace(/,/g, ""));
  return String(value).trim() !== "" && !Number.isNaN(n)
    ? n.toLocaleString("th-TH")
    : String(value);
}

function moodLabel(key) {
  const found = MOODS.find((m) => m.key === key);
  return found ? found.label : key;
}

/* --------------------------------------------------------------------------
   1) หน้า product.html — แสดงสินค้า + กรอง mood
   -------------------------------------------------------------------------- */
function initProductPage() {
  const filterBar = document.getElementById("filter-bar");
  const list = document.getElementById("product-list");
  if (!filterBar || !list) return;

  let products = [];
  const params = new URLSearchParams(window.location.search);
  const requested = (params.get("mood") || "all").toLowerCase();
  let activeMood = MOODS.some((m) => m.key === requested) ? requested : "all";

  function buildProductCard(product) {
    const card = el("article", "card");
    card.dataset.mood = product.mood;

    const media = el("div", "card__media");
    const img = el("img");
    img.src = product.image;
    img.alt = product.name;
    img.loading = "lazy";
    media.appendChild(img);

    const body = el("div", "card__body");

    const meta = el("div", "card__meta");
    const label = el("span", "mood-label");
    label.appendChild(el("span", "mood-dot"));
    label.appendChild(document.createTextNode(moodLabel(product.mood)));
    meta.appendChild(label);
    meta.appendChild(
      el("span", "tag", product.size ? product.size : product.type === "rollon" ? "โรลออน" : "")
    );
    if (!meta.lastChild.textContent) meta.removeChild(meta.lastChild);

    const title = el("h3", "card__title", product.name);

    const footer = el("div", "card__footer");
    const price = el("span", "price", formatNumber(product.price));
    price.appendChild(el("small", null, "บาท"));

    const itemName = product.size ? `${product.name} ${product.size}` : product.name;
    const orderParams = new URLSearchParams({ item: itemName, price: product.price });
    const orderLink = el("a", "btn", "สั่งซื้อ");
    orderLink.href = `order.html?${orderParams.toString()}`;

    footer.appendChild(price);
    footer.appendChild(orderLink);

    body.appendChild(meta);
    body.appendChild(title);
    body.appendChild(footer);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function renderProducts() {
    list.textContent = "";
    const visible =
      activeMood === "all" ? products : products.filter((p) => p.mood === activeMood);

    if (visible.length === 0) {
      list.appendChild(el("p", null, "ยังไม่มีสินค้าในหมวดนี้"));
      return;
    }
    visible.forEach((p) => list.appendChild(buildProductCard(p)));
  }

  function renderFilters() {
    filterBar.textContent = "";
    MOODS.forEach((m) => {
      const chip = el("button", "chip");
      chip.type = "button";
      chip.dataset.mood = m.key === "all" ? "" : m.key;
      chip.setAttribute("aria-pressed", String(m.key === activeMood));

      if (m.key !== "all") chip.appendChild(el("span", "mood-dot"));
      chip.appendChild(document.createTextNode(m.label));

      chip.addEventListener("click", () => {
        activeMood = m.key;
        filterBar
          .querySelectorAll(".chip")
          .forEach((c, i) => c.setAttribute("aria-pressed", String(MOODS[i].key === activeMood)));
        renderProducts();
      });
      filterBar.appendChild(chip);
    });
  }

  renderFilters();

  fetch("products.json")
    .then((res) => {
      if (!res.ok) throw new Error("โหลด products.json ไม่สำเร็จ");
      return res.json();
    })
    .then((data) => {
      products = data;
      renderProducts();
    })
    .catch((error) => {
      console.error(error);
      list.textContent = "";
      list.appendChild(el("p", null, "ไม่สามารถโหลดข้อมูลสินค้าได้ กรุณาลองใหม่อีกครั้ง"));
    });
}

/* --------------------------------------------------------------------------
   2) หน้า order.html — เติมฟอร์มจาก URL + ส่งคำสั่งซื้อ
   -------------------------------------------------------------------------- */
function initOrderPage() {
  const form = document.getElementById("orderForm");
  if (!form) return;

  // เติมชื่อสินค้า (#items) และราคา (#total) จาก URL parameter ทันทีที่โหลดหน้า
  const params = new URLSearchParams(window.location.search);
  const item = params.get("item");
  const price = params.get("price");

  const itemsField = document.getElementById("items");
  const totalField = document.getElementById("total");

  if (itemsField && item !== null) itemsField.value = item;
  if (totalField && price !== null) totalField.value = price;

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const payload = {
      customerName: document.getElementById("customerName").value.trim(),
      contact: document.getElementById("contact").value.trim(),
      items: document.getElementById("items").value.trim(),
      total: document.getElementById("total").value.trim(),
      note: document.getElementById("note").value.trim(),
    };

    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;

    fetch(ORDER_ENDPOINT, {
      method: "POST",
      body: JSON.stringify(payload),
    })
      .then(() => {
        window.location.href = "thankyou.html";
      })
      .catch((error) => {
        console.error(error);
        alert("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
        if (submitButton) submitButton.disabled = false;
      });
  });
}

/* --------------------------------------------------------------------------
   3) หน้า admin.html — ดึง CSV จาก Google Sheet มาแสดงเป็นตาราง
   -------------------------------------------------------------------------- */

// parse CSV เอง: รองรับ "ข้อความในเครื่องหมายคำพูด", "" (quote ซ้อน), คอมมาและขึ้นบรรทัดใหม่ในช่อง, CRLF, BOM
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function initAdminPage() {
  const tbody = document.querySelector("#ordersTable tbody");
  if (!tbody) return;

  const COLUMNS = 6;

  function showMessage(message) {
    tbody.textContent = "";
    const tr = el("tr");
    const td = el("td", null, message);
    td.colSpan = COLUMNS;
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  showMessage("กำลังโหลดข้อมูล...");

  fetch(ORDERS_CSV_URL)
    .then((res) => {
      if (!res.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ");
      return res.text();
    })
    .then((csv) => {
      let rows = parseCSV(csv);

      // ถ้าแถวแรกเป็นหัวตาราง (ช่องวันเวลาไม่มีตัวเลขเลย) ให้ข้ามไป
      if (rows.length > 0 && !/\d/.test(rows[0][0] || "")) rows.shift();

      if (rows.length === 0) {
        showMessage("ยังไม่มีคำสั่งซื้อ");
        return;
      }

      // แถวใหม่ถูกเพิ่มต่อท้ายเสมอ จึงกลับลำดับเพื่อให้ล่าสุดขึ้นก่อน
      rows.reverse();

      tbody.textContent = "";
      rows.forEach((cells) => {
        const tr = el("tr");
        for (let i = 0; i < COLUMNS; i++) {
          const value = cells[i] !== undefined ? cells[i] : "";
          tr.appendChild(el("td", null, i === 4 ? formatNumber(value) : value));
        }
        tbody.appendChild(tr);
      });
    })
    .catch((error) => {
      console.error(error);
      showMessage("ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
    });
}

/* --------------------------------------------------------------------------
   เริ่มทำงาน
   -------------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  initProductPage();
  initOrderPage();
  initAdminPage();
});

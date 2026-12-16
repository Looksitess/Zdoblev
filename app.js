import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";

const SUPABASE_URL = "https://qqkyfshavxsvcsgqpwcr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_SJ7bb16eP6I39MU0ZAKe2A_VwyS9CLy";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

let products = [];
let categories = [];
let cart = [];
let activeFilter = "all";

const grid = document.querySelector("#product-grid");
const count = document.querySelector("#cart-count");
const drawer = document.querySelector("#cart-drawer");
const backdrop = document.querySelector("#cart-backdrop");
const catalogStatus = document.querySelector("#catalog-status");
const checkoutForm = document.querySelector("#checkout-form");
const checkoutOpen = document.querySelector("#checkout-open");
const checkoutMessage = document.querySelector("#checkout-message");
const addressField = document.querySelector("#address-field");
const fulfillmentSelect = checkoutForm.elements.fulfillment_method;

const money = value => new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 }).format(Number(value || 0)) + " грн";
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));

function categoryIcon(name) {
  const text = String(name || "").toLowerCase();
  if (text.includes("булоч")) return "🥐";
  if (text.includes("пир")) return "🧁";
  if (text.includes("печ")) return "🍪";
  if (text.includes("десерт")) return "🍮";
  return "🥯";
}

function renderFilters() {
  const filters = document.querySelector("#filters");
  const all = '<button class="filter active" data-filter="all">Усе</button>';
  filters.innerHTML = all + categories.map(category =>
    '<button class="filter" data-filter="' + escapeHtml(category.id) + '">' + escapeHtml(category.name) + '</button>'
  ).join("");
}

function renderProducts() {
  const shown = activeFilter === "all" ? products : products.filter(p => p.category_id === activeFilter);
  if (!shown.length) {
    grid.innerHTML = '<div class="catalog-empty"><span>✳</span><h3>Каталог наповнюється</h3><p>Незабаром тут з’являться свіжі булочки та пиріжні.</p></div>';
    return;
  }
  grid.innerHTML = shown.map(p => {
    const image = p.image_url
      ? '<img src="' + escapeHtml(p.image_url) + '" alt="' + escapeHtml(p.name) + '" loading="lazy">'
      : '<span aria-hidden="true">' + categoryIcon(p.category_name) + '</span>';
    const canBuy = Number(p.price) > 0 && p.is_available;
    return '<article class="product-card"><div class="product-art">' + image + '</div><div class="product-info"><h3>' + escapeHtml(p.name) + '</h3><p>' + escapeHtml(p.description || p.weight_grams ? (p.description || "") + (p.weight_grams ? " · " + p.weight_grams + " г" : "") : "Свіжа випічка") + '</p><div class="product-meta"><span>' + (Number(p.price) > 0 ? money(p.price) : "Ціну уточнюємо") + '</span><button class="add-button" data-add="' + p.id + '" aria-label="Додати ' + escapeHtml(p.name) + ' до кошика" ' + (canBuy ? "" : "disabled") + '>+</button></div></div></article>';
  }).join("");
}

function renderCart() {
  count.textContent = cart.reduce((sum, item) => sum + item.qty, 0);
  const target = document.querySelector("#cart-items");
  target.innerHTML = cart.length ? cart.map(item =>
    '<div class="cart-row"><span>' + escapeHtml(item.name) + ' × ' + item.qty + '<small>' + money(item.price * item.qty) + '</small></span><button data-remove="' + item.id + '">Прибрати</button></div>'
  ).join("") : '<p class="empty-cart">Поки що тут порожньо.</p>';
  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  document.querySelector("#cart-total").textContent = "Разом: " + money(total);
  checkoutOpen.disabled = cart.length === 0;
}

function openCart() {
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  backdrop.hidden = false;
}
function closeCart() {
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
  backdrop.hidden = true;
}
function showMessage(message, error) {
  checkoutMessage.textContent = message;
  checkoutMessage.classList.toggle("error", Boolean(error));
}

async function loadCatalog() {
  catalogStatus.textContent = "Завантажуємо каталог…";
  const categoryResult = await supabase.from("zdoblev_categories")
    .select("id,name,slug,sort_order").eq("is_active", true).order("sort_order");
  if (categoryResult.error) throw categoryResult.error;
  categories = categoryResult.data || [];

  const productResult = await supabase.from("zdoblev_products")
    .select("id,category_id,name,description,price,old_price,weight_grams,is_available,is_featured,zdoblev_product_images(image_url,alt_text,sort_order),zdoblev_categories(name,is_active)")
    .eq("is_available", true).order("created_at", { ascending: false });
  if (productResult.error) throw productResult.error;

  products = (productResult.data || [])
    .filter(p => p.zdoblev_categories && p.zdoblev_categories.is_active)
    .map(p => ({
      ...p,
      category_name: p.zdoblev_categories.name,
      image_url: (p.zdoblev_product_images || []).sort((a,b) => a.sort_order-b.sort_order)[0]?.image_url || ""
    }));
  renderFilters();
  renderProducts();
  catalogStatus.textContent = products.length ? "Асортимент магазину." : "Каталог поки порожній. Додайте перші товари через адмін-панель після налаштування доступу.";
}

document.querySelector("#filters").addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  activeFilter = button.dataset.filter;
  document.querySelectorAll(".filter").forEach(el => el.classList.toggle("active", el === button));
  renderProducts();
});

grid.addEventListener("click", event => {
  const button = event.target.closest("[data-add]");
  if (!button || button.disabled) return;
  const product = products.find(item => item.id === button.dataset.add);
  if (!product) return;
  const item = cart.find(row => row.id === product.id);
  if (item) item.qty = Math.min(item.qty + 1, 50);
  else cart.push({ id: product.id, name: product.name, price: Number(product.price), qty: 1 });
  renderCart();
});

document.querySelector("#cart-items").addEventListener("click", event => {
  const button = event.target.closest("[data-remove]");
  if (!button) return;
  cart = cart.filter(item => item.id !== button.dataset.remove);
  renderCart();
});

document.querySelector("#cart-open").addEventListener("click", openCart);
document.querySelector("#cart-close").addEventListener("click", closeCart);
backdrop.addEventListener("click", closeCart);
document.addEventListener("keydown", event => { if (event.key === "Escape") closeCart(); });

checkoutOpen.addEventListener("click", () => {
  checkoutForm.hidden = !checkoutForm.hidden;
  checkoutOpen.textContent = checkoutForm.hidden ? "Оформити замовлення" : "Сховати форму";
  if (!checkoutForm.hidden) checkoutForm.elements.customer_name.focus();
});
fulfillmentSelect.addEventListener("change", () => {
  const delivery = fulfillmentSelect.value === "delivery";
  addressField.hidden = !delivery;
  checkoutForm.elements.delivery_address.required = delivery;
});

checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!cart.length) return;
  const submit = document.querySelector("#checkout-submit");
  submit.disabled = true;
  showMessage("Надсилаємо замовлення…", false);
  const form = new FormData(checkoutForm);
  const payload = {
    customer_name: form.get("customer_name"),
    customer_phone: form.get("customer_phone"),
    customer_email: form.get("customer_email") || null,
    fulfillment_method: form.get("fulfillment_method"),
    delivery_address: form.get("delivery_address") || "",
    requested_date: form.get("requested_date") || null,
    customer_comment: form.get("customer_comment") || "",
    website: form.get("website") || "",
    items: cart.map(item => ({ product_id: item.id, quantity: item.qty }))
  };
  try {
    const response = await fetch(SUPABASE_URL + "/functions/v1/zdoblev-create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || "Не вдалося оформити замовлення.");
    showMessage("Замовлення №" + result.order_number + " прийнято! Ми зв’яжемося з вами для підтвердження.", false);
    cart = [];
    renderCart();
    checkoutForm.reset();
    addressField.hidden = true;
    checkoutForm.hidden = false;
    checkoutOpen.hidden = true;
  } catch (error) {
    showMessage(error.message || "Помилка з’єднання. Спробуйте пізніше.", true);
  } finally {
    submit.disabled = false;
  }
});

renderCart();
loadCatalog().catch(error => {
  console.error("Catalog load failed:", error);
  catalogStatus.textContent = "Не вдалося завантажити каталог. Перевірте з’єднання або спробуйте пізніше.";
  grid.innerHTML = '<div class="catalog-empty"><h3>Каталог тимчасово недоступний</h3><p>Спробуйте оновити сторінку трохи пізніше.</p></div>';
});

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";

const supabase = createClient(
  "https://qqkyfshavxsvcsgqpwcr.supabase.co",
  "sb_publishable_SJ7bb16eP6I39MU0ZAKe2A_VwyS9CLy"
);
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const money = (value) => new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 }).format(Number(value || 0)) + " грн";
const message = (selector, text, error = false) => {
  const el = $(selector);
  el.textContent = text;
  el.className = error ? "admin-error" : "admin-ok";
};
const orderStatuses = [
  ["new", "Нове"], ["confirmed", "Підтверджене"], ["preparing", "Готується"],
  ["ready", "Готове до видачі"], ["completed", "Виконане"], ["cancelled", "Скасоване"]
];
let productRows = [];
let categoryRows = [];

async function checkAdmin() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    $("#login-card").classList.remove("admin-hidden");
    $("#dashboard").classList.add("admin-hidden");
    return false;
  }
  const { data, error } = await supabase.rpc("zdoblev_is_admin");
  if (error || data !== true) {
    await supabase.auth.signOut();
    $("#login-card").classList.remove("admin-hidden");
    $("#dashboard").classList.add("admin-hidden");
    message("#login-message", "Цей обліковий запис не має прав адміністратора.", true);
    return false;
  }
  $("#login-card").classList.add("admin-hidden");
  $("#dashboard").classList.remove("admin-hidden");
  await loadDashboard();
  return true;
}

document.querySelectorAll("[data-toggle-password]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.togglePassword);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Приховати" : "Показати";
    button.setAttribute("aria-pressed", String(show));
    button.setAttribute("aria-label", show ? "Приховати пароль" : "Показати пароль");
  });
});

$("#forgot-password").addEventListener("click", async () => {
  const emailInput = $("#login-form").querySelector('input[name="email"]');
  const email = String(emailInput?.value || "").normalize("NFKC").replace(/[\\u200B-\\u200D\\uFEFF]/g, "").trim().toLowerCase();
  if (!email) {
    message("#login-message", "Спочатку введіть електронну пошту.", true);
    emailInput?.focus();
    return;
  }
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    message("#login-message", "Перевірте адресу електронної пошти. Приклад: name@gmail.com", true);
    emailInput?.focus();
    return;
  }
  emailInput.value = email;
  const button = $("#forgot-password");
  button.disabled = true;
  const redirectTo = window.location.origin + window.location.pathname;
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      message("#login-message", "Не вдалося надіслати лист: " + error.message, true);
    } else {
      message("#login-message", "Якщо для цієї пошти є обліковий запис, лист для скидання пароля надіслано. Перевірте вхідні та папку «Спам».", false);
    }
  } catch (error) {
    message("#login-message", "Не вдалося надіслати лист. Перевірте адресу та спробуйте ще раз.", true);
  } finally {
    button.disabled = false;
  }
});

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email")).trim(),
    password: String(form.get("password"))
  });
  if (error) {
    message("#login-message", "Не вдалося увійти. Перевірте пошту та пароль. Якщо пароль не пам’ятаєте, скористайтеся кнопкою «Забули пароль?».", true);
    return;
  }
  await checkAdmin();
});

$("#recovery-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const password = String(form.get("password") || "");
  const confirmation = String(form.get("password_confirm") || "");
  if (password.length < 8) {
    message("#recovery-message", "Пароль має містити щонайменше 8 символів.", true);
    return;
  }
  if (password !== confirmation) {
    message("#recovery-message", "Паролі не збігаються. Перевірте обидва поля.", true);
    return;
  }
  const button = $("#save-new-password");
  button.disabled = true;
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    message("#recovery-message", "Не вдалося змінити пароль: " + error.message, true);
    button.disabled = false;
    return;
  }
  message("#recovery-message", "Пароль успішно змінено. Тепер увійдіть із новим паролем.", false);
  await supabase.auth.signOut();
  $("#password-recovery-card").classList.add("admin-hidden");
  $("#login-card").classList.remove("admin-hidden");
  $("#login-form").reset();
  button.disabled = false;
});

$("#logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  location.reload();
});

async function loadDashboard() {
  const { data: categories, error: categoryError } = await supabase
    .from("zdoblev_categories").select("id,name").eq("is_active", true).order("sort_order");
  if (categoryError) {
    message("#product-message", "Не вдалося завантажити категорії: " + categoryError.message, true);
    return;
  }
  categoryRows = categories || [];
  $("#product-form [name=category_id]").innerHTML = categoryRows
    .map((category) => '<option value="' + category.id + '">' + escapeHtml(category.name) + "</option>").join("");

  const { data: products, error: productError } = await supabase
    .from("zdoblev_products")
    .select("id,name,slug,category_id,price,weight_grams,stock_quantity,description,composition,allergens,is_available,is_featured,zdoblev_product_images(id,image_url,alt_text,sort_order)")
    .order("created_at", { ascending: false });
  productRows = products || [];
  $("#products-body").innerHTML = productError
    ? '<tr><td colspan="4">Не вдалося завантажити товари.</td></tr>'
    : productRows.map((product) => '<tr><td>' + escapeHtml(product.name) +
      '</td><td>' + money(product.price) + '</td><td>' +
      (product.is_available ? "Доступний" : "Прихований") + '</td><td><div class="admin-actions">' +
      '<button type="button" class="outline-button" data-edit-product="' + product.id + '">Редагувати</button>' +
      '<button type="button" class="outline-button" data-toggle-product="' + product.id + '">' +
      (product.is_available ? "Приховати" : "Показати") + '</button></div></td></tr>').join("");

  const { data: orders, error: orderError } = await supabase
    .from("zdoblev_orders")
    .select("id,order_number,customer_name,customer_phone,total,status,created_at")
    .order("created_at", { ascending: false }).limit(100);
  $("#orders-body").innerHTML = orderError
    ? '<tr><td colspan="5">Не вдалося завантажити замовлення.</td></tr>'
    : (orders || []).map((order) => '<tr><td>' + order.order_number +
      '</td><td>' + escapeHtml(order.customer_name) +
      '</td><td>' + escapeHtml(order.customer_phone) +
      '</td><td>' + money(order.total) + '</td><td><select data-order-status="' + order.id + '">' +
      orderStatuses.map(([value, label]) => '<option value="' + value + '"' + (order.status === value ? " selected" : "") + '>' + label + '</option>').join("") +
      '</select></td></tr>').join("");
}

function resetProductForm() {
  $("#product-form").reset();
  $("#product-form [name=product_id]").value = "";
  $("#product-save").textContent = "Додати товар";
  $("#product-cancel").hidden = true;
}

function startProductEdit(id) {
  const product = productRows.find((row) => row.id === id);
  if (!product) return;
  const form = $("#product-form");
  form.elements.name.value = product.name || "";
  form.elements.category_id.value = product.category_id || "";
  form.elements.price.value = product.price ?? "";
  form.elements.weight_grams.value = product.weight_grams ?? "";
  form.elements.stock_quantity.value = product.stock_quantity ?? 0;
  form.elements.description.value = product.description || "";
  form.elements.composition.value = product.composition || "";
  form.elements.allergens.value = product.allergens || "";
  form.elements.image_url.value = "";
  form.elements.is_available.checked = Boolean(product.is_available);
  form.elements.is_featured.checked = Boolean(product.is_featured);
  form.elements.product_id.value = product.id;
  $("#product-save").textContent = "Зберегти зміни";
  $("#product-cancel").hidden = false;
  message("#product-message", "Редагуєте товар «" + product.name + "». Якщо фото змінювати не потрібно, залиште поле посилання порожнім.");
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

$("#product-cancel").addEventListener("click", resetProductForm);

$("#products-body").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-product]");
  if (editButton) {
    startProductEdit(editButton.dataset.editProduct);
    return;
  }
  const toggleButton = event.target.closest("[data-toggle-product]");
  if (!toggleButton) return;
  const product = productRows.find((row) => row.id === toggleButton.dataset.toggleProduct);
  if (!product) return;
  toggleButton.disabled = true;
  const { error } = await supabase.from("zdoblev_products")
    .update({ is_available: !product.is_available }).eq("id", product.id);
  if (error) message("#product-message", "Не вдалося змінити доступність: " + error.message, true);
  else {
    message("#product-message", product.is_available ? "Товар приховано з каталогу." : "Товар знову доступний у каталозі.");
    await loadDashboard();
  }
  toggleButton.disabled = false;
});

$("#orders-body").addEventListener("change", async (event) => {
  const select = event.target.closest("[data-order-status]");
  if (!select) return;
  select.disabled = true;
  const { error } = await supabase.from("zdoblev_orders")
    .update({ status: select.value }).eq("id", select.dataset.orderStatus);
  if (error) {
    message("#product-message", "Не вдалося оновити статус замовлення: " + error.message, true);
    await loadDashboard();
  } else {
    message("#product-message", "Статус замовлення оновлено.");
  }
  select.disabled = false;
});

$("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = String(form.get("name") || "").trim();
  const slugBase = name.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const productId = String(form.get("product_id") || "");
  const product = {
    name,
    category_id: form.get("category_id"),
    price: Number(form.get("price")),
    weight_grams: form.get("weight_grams") ? Number(form.get("weight_grams")) : null,
    stock_quantity: Math.max(0, Number(form.get("stock_quantity") || 0)),
    description: String(form.get("description") || "").trim() || null,
    composition: String(form.get("composition") || "").trim() || null,
    allergens: String(form.get("allergens") || "").trim() || null,
    is_available: form.has("is_available"),
    is_featured: form.has("is_featured")
  };
  const saveButton = $("#product-save");
  saveButton.disabled = true;
  try {
    let savedId = productId;
    if (productId) {
      const { error } = await supabase.from("zdoblev_products").update(product).eq("id", productId);
      if (error) throw error;
    } else {
      product.slug = (slugBase || "product") + "-" + crypto.randomUUID().slice(0, 8);
      const { data, error } = await supabase.from("zdoblev_products").insert(product).select("id").single();
      if (error) throw error;
      savedId = data.id;
    }
    const imageUrl = String(form.get("image_url") || "").trim();
    if (imageUrl) {
      const existingImage = productRows.find((row) => row.id === savedId)?.zdoblev_product_images?.[0];
      if (existingImage) {
        const { error } = await supabase.from("zdoblev_product_images")
          .update({ image_url: imageUrl, alt_text: name }).eq("id", existingImage.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("zdoblev_product_images")
          .insert({ product_id: savedId, image_url: imageUrl, alt_text: name });
        if (error) throw error;
      }
    }
    resetProductForm();
    message("#product-message", productId ? "Зміни товару збережено." : "Товар успішно додано.");
    await loadDashboard();
  } catch (error) {
    message("#product-message", "Не вдалося зберегти товар: " + error.message, true);
  } finally {
    saveButton.disabled = false;
  }
});

supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    $("#login-card").classList.add("admin-hidden");
    $("#dashboard").classList.add("admin-hidden");
    $("#password-recovery-card").classList.remove("admin-hidden");
    $("#new-password").focus();
  }
  if (event === "SIGNED_OUT") {
    $("#login-card").classList.remove("admin-hidden");
    $("#dashboard").classList.add("admin-hidden");
  }
});
checkAdmin();

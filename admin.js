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

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email")).trim(),
    password: String(form.get("password"))
  });
  if (error) {
    message("#login-message", "Не вдалося увійти. Перевірте пошту та пароль.", true);
    return;
  }
  await checkAdmin();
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
  $("#product-form [name=category_id]").innerHTML = (categories || [])
    .map((category) => '<option value="' + category.id + '">' + escapeHtml(category.name) + "</option>").join("");

  const { data: products, error: productError } = await supabase
    .from("zdoblev_products").select("id,name,price,is_available")
    .order("created_at", { ascending: false });
  $("#products-body").innerHTML = productError
    ? '<tr><td colspan="3">Не вдалося завантажити товари.</td></tr>'
    : (products || []).map((product) => '<tr><td>' + escapeHtml(product.name) +
      '</td><td>' + money(product.price) + '</td><td>' +
      (product.is_available ? "Доступний" : "Прихований") + '</td></tr>').join("");

  const { data: orders, error: orderError } = await supabase
    .from("zdoblev_orders")
    .select("order_number,customer_name,customer_phone,total,status,created_at")
    .order("created_at", { ascending: false }).limit(100);
  $("#orders-body").innerHTML = orderError
    ? '<tr><td colspan="5">Не вдалося завантажити замовлення.</td></tr>'
    : (orders || []).map((order) => '<tr><td>' + order.order_number +
      '</td><td>' + escapeHtml(order.customer_name) +
      '</td><td>' + escapeHtml(order.customer_phone) +
      '</td><td>' + money(order.total) +
      '</td><td>' + escapeHtml(order.status) + '</td></tr>').join("");
}

$("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = String(form.get("name") || "").trim();
  const slugBase = name.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const slug = (slugBase || "product") + "-" + crypto.randomUUID().slice(0, 8);
  const product = {
    name,
    slug,
    category_id: form.get("category_id"),
    price: Number(form.get("price")),
    weight_grams: form.get("weight_grams") ? Number(form.get("weight_grams")) : null,
    description: String(form.get("description") || "").trim() || null,
    is_available: form.has("is_available"),
    is_featured: form.has("is_featured")
  };
  const { data, error } = await supabase.from("zdoblev_products").insert(product).select("id").single();
  if (error) {
    message("#product-message", "Не вдалося зберегти товар: " + error.message, true);
    return;
  }
  const imageUrl = String(form.get("image_url") || "").trim();
  if (imageUrl) {
    const { error: imageError } = await supabase.from("zdoblev_product_images")
      .insert({ product_id: data.id, image_url: imageUrl, alt_text: name });
    if (imageError) {
      message("#product-message", "Товар збережено, але фото не додано: " + imageError.message, true);
      await loadDashboard();
      return;
    }
  }
  event.currentTarget.reset();
  message("#product-message", "Товар успішно додано.");
  await loadDashboard();
});

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    $("#login-card").classList.remove("admin-hidden");
    $("#dashboard").classList.add("admin-hidden");
  }
});
checkAdmin();

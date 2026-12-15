const products=[
 {id:1,name:"Булочка з корицею",category:"Булочки",icon:"🥐",description:"Демонстраційна позиція"},
 {id:2,name:"Солодка здоба",category:"Булочки",icon:"🥯",description:"Демонстраційна позиція"},
 {id:3,name:"Міні-еклер",category:"Пиріжні",icon:"🧁",description:"Демонстраційна позиція"},
 {id:4,name:"Шоколадне тістечко",category:"Пиріжні",icon:"🍰",description:"Демонстраційна позиція"},
 {id:5,name:"Свіжий круасан",category:"Випічка",icon:"🥐",description:"Демонстраційна позиція"},
 {id:6,name:"Печиво до чаю",category:"Випічка",icon:"🍪",description:"Демонстраційна позиція"}
];
let cart=[];
const grid=document.querySelector("#product-grid");
const count=document.querySelector("#cart-count");
const drawer=document.querySelector("#cart-drawer");
const backdrop=document.querySelector("#cart-backdrop");
function renderProducts(filter="Усе"){
 const shown=filter==="Усе"?products:products.filter(p=>p.category===filter);
 grid.innerHTML=shown.map(p=>`<article class="product-card"><div class="product-art" aria-hidden="true">${p.icon}</div><div class="product-info"><h3>${p.name}</h3><p>${p.description}</p><div class="product-meta"><span>Ціну буде додано</span><button class="add-button" data-add="${p.id}" aria-label="Додати ${p.name} до кошика">+</button></div></div></article>`).join("");
}
function renderCart(){
 count.textContent=cart.reduce((sum,item)=>sum+item.qty,0);
 const target=document.querySelector("#cart-items");
 target.innerHTML=cart.length?cart.map(item=>`<div class="cart-row"><span>${item.name} × ${item.qty}</span><button data-remove="${item.id}">Прибрати</button></div>`).join(""):'<p class="empty-cart">Поки що тут порожньо.</p>';
}
function openCart(){drawer.classList.add("open");drawer.setAttribute("aria-hidden","false");backdrop.hidden=false;}
function closeCart(){drawer.classList.remove("open");drawer.setAttribute("aria-hidden","true");backdrop.hidden=true;}
document.querySelector("#filters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderProducts(b.dataset.filter);});
grid.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const p=products.find(x=>x.id===Number(b.dataset.add));const item=cart.find(x=>x.id===p.id);if(item)item.qty++;else cart.push({...p,qty:1});renderCart();});
document.querySelector("#cart-items").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;cart=cart.filter(x=>x.id!==Number(b.dataset.remove));renderCart();});
document.querySelector("#cart-open").addEventListener("click",openCart);
document.querySelector("#cart-close").addEventListener("click",closeCart);
backdrop.addEventListener("click",closeCart);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeCart();});
renderProducts();renderCart();
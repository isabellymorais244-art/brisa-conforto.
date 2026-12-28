const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");

const app = express();
const db = new Database(path.join(__dirname, "brisa.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
 price_cents INTEGER NOT NULL DEFAULT 0, stock INTEGER NOT NULL DEFAULT 0,
 sku TEXT DEFAULT '', description TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL,
 address TEXT DEFAULT '', items_json TEXT NOT NULL, total_cents INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'novo', payment_status TEXT NOT NULL DEFAULT 'pendente',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);`);
const username = process.env.ADMIN_USER || "admin";
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12) {
  console.error("Defina ADMIN_PASSWORD com pelo menos 12 caracteres antes de iniciar.");
  process.exit(1);
}
const existing = db.prepare("SELECT id FROM admins WHERE username=?").get(username);
if (!existing) db.prepare("INSERT INTO admins(username,password_hash) VALUES(?,?)").run(username,bcrypt.hashSync(password,12));

app.use(helmet({contentSecurityPolicy:false}));
app.use(express.urlencoded({extended:false,limit:"100kb"}));
app.use(express.json({limit:"100kb"}));
app.use(session({
 secret: process.env.SESSION_SECRET || crypto.randomBytes(48).toString("hex"),
 resave:false, saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",maxAge:8*60*60*1000}
}));
const money = n => (n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function auth(req,res,next){if(!req.session.admin)return res.redirect("/admin/login");next();}
function page(title,body){return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Brisa & Conforto</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f7f5;color:#183238;font:15px Arial,sans-serif}header{background:#123c46;color:#fff;padding:18px 5%;display:flex;justify-content:space-between;align-items:center}header b{font-size:19px}a{color:#17636a}main{max-width:1100px;margin:28px auto;padding:0 18px}.card{background:white;border:1px solid #e0e8e4;border-radius:14px;padding:20px;margin:14px 0;box-shadow:0 5px 18px #163b4409}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}.stat{font-size:27px;font-weight:800;color:#17636a}label{display:block;font-weight:700;font-size:13px;margin:12px 0 5px}input,select,textarea{width:100%;padding:11px;border:1px solid #ccd9d4;border-radius:8px;font:inherit}button,.btn{background:#17636a;color:white;border:0;border-radius:8px;padding:11px 15px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-block}button.secondary,.secondary{background:#e8f1ed;color:#123c46}.danger{background:#a83b36}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:11px;border-bottom:1px solid #e5ece8;font-size:13px}th{color:#617477}form.inline{display:inline}small,.muted{color:#647579}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.right{margin-left:auto}.notice{background:#fff6e8;border:1px solid #f2d9a8;padding:12px;border-radius:9px;font-size:13px;line-height:1.5}.actions{display:flex;gap:8px;flex-wrap:wrap}@media(max-width:650px){table{display:block;overflow:auto}.card{padding:14px}}
</style></head><body><header><b>BRISA & CONFORTO · ADMINISTRAÇÃO</b><a style="color:white" href="/admin/logout">Sair</a></header><main>${body}</main></body></html>`;}
app.use(express.static(path.join(__dirname, "public")));
app.get("/",(req,res)=>res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/admin/login",(req,res)=>res.send(page("Entrar",`<section class="card" style="max-width:420px;margin:8vh auto"><h1>Entrar no painel</h1><p class="muted">Acesso restrito ao administrador da loja.</p>${req.query.e?'<p style="color:#a33">Usuário ou senha inválidos.</p>':''}<form method="post"><label>Usuário</label><input name="username" required autocomplete="username"><label>Senha</label><input name="password" type="password" required autocomplete="current-password"><p><button type="submit">Entrar</button></p></form></section>`)));
app.post("/admin/login",(req,res)=>{const a=db.prepare("SELECT * FROM admins WHERE username=?").get(req.body.username);if(!a||!bcrypt.compareSync(req.body.password,a.password_hash))return res.redirect("/admin/login?e=1");req.session.regenerate(err=>{if(err)return res.status(500).send("Erro ao iniciar sessão");req.session.admin=a.username;res.redirect("/admin");});});
app.get("/admin/logout",(req,res)=>req.session.destroy(()=>res.redirect("/admin/login")));
app.get("/admin",auth,(req,res)=>{
 const p=db.prepare("SELECT COUNT(*) n FROM products").get().n, active=db.prepare("SELECT COUNT(*) n FROM products WHERE active=1").get().n;
 const o=db.prepare("SELECT COUNT(*) n FROM orders").get().n, pending=db.prepare("SELECT COUNT(*) n FROM orders WHERE payment_status='pendente'").get().n;
 res.send(page("Painel",`<h1>Painel administrativo</h1><p class="muted">Bem-vindo, ${esc(req.session.admin)}.</p><div class="grid"><div class="card"><small>Produtos cadastrados</small><div class="stat">${p}</div></div><div class="card"><small>Produtos ativos</small><div class="stat">${active}</div></div><div class="card"><small>Pedidos recebidos</small><div class="stat">${o}</div></div><div class="card"><small>Pagamentos pendentes</small><div class="stat">${pending}</div></div></div><div class="card"><div class="actions"><a class="btn" href="/admin/products">Gerenciar produtos</a><a class="btn secondary" href="/admin/products/new">Cadastrar produto</a><a class="btn secondary" href="/admin/orders">Ver pedidos</a></div></div><div class="notice"><b>Segurança:</b> antes de publicar, configure HTTPS, SESSION_SECRET forte, senha administrativa exclusiva e backups. O armazenamento de sessão padrão é para protótipo; use um armazenamento persistente de sessões em produção.</div>`));
});
app.get("/admin/products",auth,(req,res)=>{const rows=db.prepare("SELECT * FROM products ORDER BY created_at DESC,id DESC").all();res.send(page("Produtos",`<div class="row"><h1>Produtos</h1><a class="btn right" href="/admin/products/new">+ Cadastrar produto</a></div><div class="card"><table><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Estoque</th><th>Status</th><th>Ações</th></tr></thead><tbody>${rows.map(p=>`<tr><td><b>${esc(p.name)}</b><br><small>${esc(p.sku)}</small></td><td>${esc(p.category)}</td><td>${money(p.price_cents)}</td><td>${p.stock}</td><td>${p.active?"Ativo":"Inativo"}</td><td><div class="actions"><a href="/admin/products/${p.id}/edit">Editar</a><form class="inline" method="post" action="/admin/products/${p.id}/delete" onsubmit="return confirm('Excluir este produto?')"><button class="danger">Excluir</button></form></div></td></tr>`).join("")||'<tr><td colspan="6">Nenhum produto cadastrado.</td></tr>'}</tbody></table></div>`));});
function productForm(p={},action="/admin/products"){return `<div class="card"><form method="post" action="${action}"><label>Nome do produto</label><input name="name" required value="${esc(p.name||"")}"><label>Categoria</label><input name="category" required value="${esc(p.category||"")}"><label>Preço (R$)</label><input name="price" type="number" min="0" step="0.01" required value="${p.price_cents!=null?(p.price_cents/100).toFixed(2):""}"><label>Estoque</label><input name="stock" type="number" min="0" step="1" value="${p.stock??0}"><label>SKU / Código</label><input name="sku" value="${esc(p.sku||"")}"><label>Descrição</label><textarea name="description" rows="4">${esc(p.description||"")}</textarea><label><input style="width:auto" type="checkbox" name="active" ${p.active===0?"":"checked"}> Produto ativo</label><p><button type="submit">Salvar produto</button> <a class="btn secondary" href="/admin/products">Cancelar</a></p></form></div>`;}
app.get("/admin/products/new",auth,(req,res)=>res.send(page("Novo produto",`<h1>Cadastrar produto</h1>${productForm()}`)));
app.post("/admin/products",auth,(req,res)=>{const price=Math.round(Number(req.body.price)*100),stock=Math.max(0,parseInt(req.body.stock||"0",10));if(!req.body.name||!req.body.category||!Number.isFinite(price)||price<0)return res.status(400).send("Dados inválidos");db.prepare("INSERT INTO products(name,category,price_cents,stock,sku,description,active) VALUES(?,?,?,?,?,?,?)").run(req.body.name,req.body.category,price,stock,req.body.sku||"",req.body.description||"",req.body.active?1:0);res.redirect("/admin/products");});
app.get("/admin/products/:id/edit",auth,(req,res)=>{const p=db.prepare("SELECT * FROM products WHERE id=?").get(req.params.id);if(!p)return res.sendStatus(404);res.send(page("Editar produto",`<h1>Editar produto</h1>${productForm(p,`/admin/products/${p.id}/edit`)}`));});
app.post("/admin/products/:id/edit",auth,(req,res)=>{const price=Math.round(Number(req.body.price)*100),stock=Math.max(0,parseInt(req.body.stock||"0",10));db.prepare("UPDATE products SET name=?,category=?,price_cents=?,stock=?,sku=?,description=?,active=? WHERE id=?").run(req.body.name,req.body.category,price,stock,req.body.sku||"",req.body.description||"",req.body.active?1:0,req.params.id);res.redirect("/admin/products");});
app.post("/admin/products/:id/delete",auth,(req,res)=>{db.prepare("DELETE FROM products WHERE id=?").run(req.params.id);res.redirect("/admin/products");});
app.get("/admin/orders",auth,(req,res)=>{const rows=db.prepare("SELECT * FROM orders ORDER BY id DESC").all();res.send(page("Pedidos",`<h1>Pedidos</h1><div class="card"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Total</th><th>Pedido</th><th>Pagamento</th><th>Atualizar</th></tr></thead><tbody>${rows.map(o=>`<tr><td>#${o.id}<br><small>${esc(o.created_at)}</small></td><td>${esc(o.customer_name)}<br>${esc(o.phone)}</td><td>${money(o.total_cents)}</td><td>${esc(o.status)}</td><td>${esc(o.payment_status)}</td><td><form method="post" action="/admin/orders/${o.id}/status"><select name="status"><option>novo</option><option>processando</option><option>enviado</option><option>concluido</option><option>cancelado</option></select><select name="payment_status"><option>pendente</option><option>pago</option><option>estornado</option></select><button>Salvar</button></form></td></tr>`).join("")||'<tr><td colspan="6">Nenhum pedido registrado ainda.</td></tr>'}</tbody></table></div>`));});
app.post("/admin/orders/:id/status",auth,(req,res)=>{db.prepare("UPDATE orders SET status=?,payment_status=? WHERE id=?").run(req.body.status,req.body.payment_status,req.params.id);res.redirect("/admin/orders");});
app.get("/api/products",(req,res)=>res.json(db.prepare("SELECT id,name,category,price_cents,stock,description FROM products WHERE active=1 AND stock>0 ORDER BY id DESC").all()));
app.post("/api/orders",(req,res)=>{
 const {name,phone,address,items}=req.body||{};
 if(!name||!phone||!Array.isArray(items)||!items.length) return res.status(400).json({error:"Pedido incompleto"});
 try {
   const createOrder = db.transaction(()=>{
     let total=0, normalized=[];
     for(const it of items){
       const p=db.prepare("SELECT * FROM products WHERE id=? AND active=1").get(Number(it.id));
       const qty=Math.max(1,Math.min(99,parseInt(it.quantity||"1",10)));
       if(!p||p.stock<qty) throw new Error("Produto indisponível ou estoque insuficiente: "+(p?p.name:"produto"));
       total+=p.price_cents*qty;
       normalized.push({id:p.id,name:p.name,price_cents:p.price_cents,quantity:qty});
     }
     const info=db.prepare("INSERT INTO orders(customer_name,phone,address,items_json,total_cents) VALUES(?,?,?,?,?)")
       .run(String(name).slice(0,150),String(phone).slice(0,40),String(address||"").slice(0,500),JSON.stringify(normalized),total);
     const updateStock=db.prepare("UPDATE products SET stock=stock-? WHERE id=?");
     normalized.forEach(it=>updateStock.run(it.quantity,it.id));
     return {order_id:info.lastInsertRowid,total_cents:total};
   });
   const result=createOrder();
   res.status(201).json({...result,message:"Pedido registrado. Pagamento ainda pendente de confirmação."});
 } catch(err) {
   res.status(400).json({error:err.message||"Não foi possível registrar o pedido."});
 }
});
const port=Number(process.env.PORT||3000);
app.listen(port,()=>console.log(`Brisa & Conforto admin disponível na porta ${port}`));

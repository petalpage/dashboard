const db = supabase.createClient(SB_URL, SB_KEY), app = document.getElementById("app"), here = location.href.split(/[?#]/)[0];
let tab = "Home", find = "", user, recovering = location.hash.includes("type=recovery"), D;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), $ = id => document.getElementById(id);
const btn = (t, a) => `<button data-a="${a}">${t}</button>`, must = r => { if (r.error) throw r.error; return r.data; };
const STAGES = ["Order Received","Order Accepted","Making Your Order","Quality Check","Packaging","Ready for Delivery","Out for Delivery","Delivered"];
const num = o => "#" + String(o.ticket).padStart(3, "0"), when = d => new Date(d).toLocaleString();
const opts = (list, cur) => list.map(([v, t]) => `<option value="${v}" ${v == cur ? "selected" : ""}>${t}</option>`).join("");
const pending = o => o.cancellations.find(c => c.status === "pending"), active = o => !o.cancelled && o.stage < 8;

async function load() {
  if (!user) return app.innerHTML = `<div class="box"><h2>Owner login</h2><input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password">${btn("Log in","in")}${btn("Forgot password","forgot")}</div>`;
  if (recovering) return app.innerHTML = `<input id="pw" type="password" placeholder="New password">${btn("Save","newpw")}`;
  if (!must(await db.rpc("is_admin"))) return app.innerHTML = "This account is not an admin. " + btn("Log out","out");
  const [orders, notes, set, prods] = (await Promise.all([db.from("orders").select("*,order_items(*),tracking_history(*),cancellations(*)").order("ticket", { ascending: false }), db.from("notifications").select().eq("read", false).order("id", { ascending: false }), db.from("settings").select().single(), db.from("products").select().order("sku")])).map(must);
  D = { orders, notes, set, prods }; draw();
}
function card(o) {
  const a = o.address, c = pending(o);
  return `<details class="box" id="o${o.id}"><summary><b>${num(o)}</b> ${esc(a.full_name)} · ₹${o.total} · ${o.cancelled ? "Cancelled" : STAGES[o.stage - 1]}</summary>
  <p>${o.is_first ? "FIRST-TIME" : "REPEAT"} · ${when(o.created_at)}<br>${esc(o.customer_email)} · ${esc(a.phone)}<br>${esc([a.house, a.street, a.city, a.state, a.pin, a.landmark, a.instructions].filter(Boolean).join(", "))}</p>
  <ul>${o.order_items.map(i => `<li>${esc(i.title)} ${esc(i.variant === "__bundle__" ? "(bundle)" : i.variant)} × ${i.qty} @ ₹${i.unit_price}</li>`).join("")}</ul>
  <p>Subtotal ₹${o.subtotal} · Delivery ₹${o.delivery_charge} · Discount ₹${o.discount} · Payment: ${o.payment_status}</p>
  <ul>${o.tracking_history.sort((x, y) => x.id - y.id).map(h => `<li>${STAGES[h.stage - 1]}: ${when(h.at)}</li>`).join("")}</ul>
  ${o.cancelled ? "" : `<select id="s${o.id}">${opts(STAGES.map((t, i) => [i + 1, t]), o.stage)}</select>${btn("Update stage","stage:" + o.id)}<select id="p${o.id}">${opts([["awaiting","Awaiting payment"],["collected","Payment collected"],["issue","Payment issue"]], o.payment_status)}</select>${btn("Update payment","pay:" + o.id)}`}
  ${o.cancellations.map(x => `<p>Cancellation (${x.status}): ${esc(x.reason)} · ${when(x.created_at)}</p>`).join("")}${c ? btn("Approve","yes:" + c.id) + btn("Reject","no:" + c.id) : ""}</details>`;
}
function draw() {
  const { orders, notes, set, prods } = D, cancels = orders.filter(pending), fresh = orders.filter(o => active(o) && o.stage === 1);
  const count = { Orders: fresh.length, Cancelled: cancels.length, Alerts: notes.length };
  const total = fresh.length + cancels.length + notes.length, open = $("menu")?.open ? "open" : "";
  let h = `<header><details id="menu" ${open}><summary aria-label="Menu">☰${total ? `<i>${total}</i>` : ""}</summary><nav>${["Home","Orders","Cancelled","History","Settings","Alerts"].map(t => btn(t + (count[t] ? ` (${count[t]})` : ""), "tab:" + t)).join("")}${btn("Logout","out")}</nav></details><h2>Welcome, Vanshika!</h2></header>`;
  if (tab === "Home") h += `<div class="box">Pending: ${fresh.length}<br>Accepted: ${orders.filter(o => active(o) && o.stage === 2).length}<br>In progress: ${orders.filter(o => active(o) && o.stage > 2).length}<br>Completed: ${orders.filter(o => !o.cancelled && o.stage === 8).length}<br>Cancelled: ${orders.filter(o => o.cancelled).length}<br>Total: ${orders.length}</div>${fresh.filter(o => Date.now() - new Date(o.created_at) > 864e5).map(o => `<div class="box">⏰ ${num(o)} pending since ${when(o.created_at)}</div>`).join("")}<h3>Recent</h3>${orders.slice(0, 5).map(card).join("")}`;
  if (tab === "Orders") h += orders.filter(active).map(card).join("") || "<p>No active orders.</p>";
  if (tab === "Cancelled") h += cancels.map(card).join("") || "<p>No requests waiting.</p>";
  if (tab === "History") h += `<input id="q" placeholder="Ticket, name, email, date or status" value="${esc(find)}">${btn("Search","search")}` + orders.filter(o => !active(o)).filter(o => [num(o), o.address.full_name, o.customer_email, when(o.created_at), o.cancelled ? "cancelled" : "delivered", o.payment_status].join(" ").toLowerCase().includes(find.toLowerCase())).map(card).join("");
  if (tab === "Settings") h += `<div class="box">Delivery charge ₹<input id="fee" type="number" min="0" value="${set.delivery_charge}">${btn("Save","fee")}</div>` + prods.map((p, i) => `<div class="box">${esc(p.sku.replace("__bundle__", "bundle"))} · ₹${p.price}<br>Stock <input id="q${i}" type="number" min="0" placeholder="unlimited" value="${p.stock ?? ""}">${btn("Save","stock:" + i)}${btn(p.available ? "Mark out of stock" : "Mark available","avail:" + i)}</div>`).join("");
  if (tab === "Alerts") h += notes.map(n => `<div class="box">${esc(n.message)} · ${when(n.created_at)}<br>${btn("Open order", `open:${n.id}:${n.order_id}`)}${btn("Mark read","read:" + n.id)}</div>`).join("") || "<p>No new alerts.</p>";
  app.innerHTML = h;
}
app.onclick = async e => {
  const [a, id, extra] = (e.target.dataset.a || "").split(":"); if (!a) return;
  try {
    if (a === "tab") { tab = id; $("menu").open = false; return draw(); }
    if (a === "search") { find = $("q").value; return draw(); }
    if (a === "in") must(await db.auth.signInWithPassword({ email: $("em").value.trim(), password: $("pw").value }));
    if (a === "forgot") { must(await db.auth.resetPasswordForEmail($("em").value.trim(), { redirectTo: here })); return alert("Reset link sent if the account exists."); }
    if (a === "newpw") { must(await db.auth.updateUser({ password: $("pw").value })); recovering = false; }
    if (a === "out") return db.auth.signOut();
    if (a === "stage") must(await db.rpc("owner_update", { p_order: id, p_stage: +$("s" + id).value }));
    if (a === "pay") must(await db.rpc("owner_update", { p_order: id, p_payment: $("p" + id).value }));
    if ((a === "yes" || a === "no") && confirm((a === "yes" ? "Approve" : "Reject") + " this cancellation?")) must(await db.rpc("decide_cancel", { p_id: +id, p_approve: a === "yes" }));
    if (a === "fee") must(await db.from("settings").update({ delivery_charge: +$("fee").value }).eq("id", 1));
    if (a === "stock") must(await db.from("products").update({ stock: $("q" + id).value === "" ? null : +$("q" + id).value }).eq("sku", D.prods[id].sku));
    if (a === "avail") must(await db.from("products").update({ available: !D.prods[id].available }).eq("sku", D.prods[id].sku));
    if (a === "read" || a === "open") must(await db.from("notifications").update({ read: true }).eq("id", id));
    if (a === "open") tab = "Home";
    await load();
    if (a === "open") { if (!$("o" + extra)) app.insertAdjacentHTML("beforeend", card(D.orders.find(o => o.id === extra))); $("o" + extra).open = true; $("o" + extra).scrollIntoView(); }
  } catch (err) { alert(err.message); }
};
const run = () => load().catch(e => app.textContent = e.message);
db.auth.onAuthStateChange((ev, s) => setTimeout(() => { if (ev === "PASSWORD_RECOVERY") recovering = true; const changed = user?.id !== s?.user?.id; user = s?.user; if (ev === "INITIAL_SESSION" || ev === "PASSWORD_RECOVERY" || changed) run(); }));
db.channel("owner").on("postgres_changes", { event: "*", schema: "public" }, () => user && run()).subscribe();

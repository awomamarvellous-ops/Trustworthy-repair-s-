import page from "./index.html";
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"content-type":"application/json"}});
const enc=new TextEncoder();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function sign(msg,secret){const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,enc.encode(msg)))}
function eq(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}
async function authed(req,env){const t=(req.headers.get("authorization")||"").replace("Bearer ","");const [exp,sig]=t.split(".");
 if(!exp||!sig||+exp<Date.now())return false;return eq(sig,await sign(exp,env.ADMIN_SECRET))}
const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
async function api(req,env,path){
 const m=req.method,db=env.DB;
 try{
 if(path==="/bookings"&&m==="POST"){
  const b=await req.json(),ip=req.headers.get("cf-connecting-ip")||"";
  const since=new Date(Date.now()-3600e3).toISOString();
  const c=await db.prepare("SELECT COUNT(*) n FROM bookings WHERE ip=? AND created>?").bind(ip,since).first();
  if(c.n>=5)return J({error:"Too many requests. Try again later."},429);
  const r={name:clean(b.nm,100),phone:clean(b.ph,20),email:clean(b.em,120),equipment:clean(b.eq,80),specific:clean(b.sp,120),fault:clean(b.fa,1000),community:clean(b.co,100),address:clean(b.ad,200),date:clean(b.dt,10),time:clean(b.tm,30)};
  if(!r.name||!r.equipment||!r.specific||!r.fault||!r.community||!r.address||!r.date||!r.time||!/^[+\d][\d\s-]{6,19}$/.test(r.phone))return J({error:"Please complete all required fields."},400);
  const A="ABCDEFGHJKMNPQRSTUVWXYZ23456789";let ref;
  for(let i=0;i<5;i++){ref="TR-"+Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>A[x%31]).join("");
   if(!(await db.prepare("SELECT 1 FROM bookings WHERE ref=?").bind(ref).first()))break}
  await db.prepare("INSERT INTO bookings(ref,name,phone,email,equipment,specific,fault,community,address,pref_date,pref_time,contact_ok,created,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(ref,r.name,r.phone,r.email,r.equipment,r.specific,r.fault,r.community,r.address,r.date,r.time,b.ok?1:0,new Date().toISOString(),ip).run();
  return J({ref});}
 if(path==="/track"&&m==="POST"){
  const b=await req.json(),row=await db.prepare("SELECT status,phone FROM bookings WHERE ref=?").bind(clean(b.ref,20).toUpperCase()).first();
  const last=s=>String(s).replace(/\D/g,"").slice(-7);
  if(!row||last(row.phone)!==last(b.phone))return J({error:"No match"},404);
  return J({status:row.status});}
 if(path==="/admin/login"&&m==="POST"){
  const b=await req.json();await new Promise(r=>setTimeout(r,400));
  if(!env.ADMIN_PASSWORD||!eq(String(b.password||""),env.ADMIN_PASSWORD))return J({error:"Wrong password"},401);
  const exp=String(Date.now()+8*3600e3);return J({token:exp+"."+await sign(exp,env.ADMIN_SECRET)});}
 if(path.startsWith("/admin")){
  if(!(await authed(req,env)))return J({error:"Unauthorized"},401);
  if(path==="/admin/bookings"&&m==="GET"){
   const {results}=await db.prepare("SELECT ref,name nm,phone ph,email em,equipment eq,specific sp,fault fa,community co,address ad,pref_date dt,pref_time tm,status,notes,created FROM bookings ORDER BY created DESC LIMIT 500").all();
   return J(results);}
  const mm=path.match(/^\/admin\/bookings\/(TR-[A-Z0-9]+)$/);
  if(mm&&m==="PATCH"){const b=await req.json();
   if(b.status!==undefined){const s=+b.status;if(!(s>=0&&s<=6))return J({error:"bad status"},400);await db.prepare("UPDATE bookings SET status=? WHERE ref=?").bind(s,mm[1]).run()}
   if(b.notes!==undefined)await db.prepare("UPDATE bookings SET notes=? WHERE ref=?").bind(clean(b.notes,2000),mm[1]).run();
   return J({ok:true});}}
 return J({error:"Not found"},404);
 }catch(e){return J({error:"Server error"},500)}}
export default{async fetch(req,env){const u=new URL(req.url);
 if(u.pathname.startsWith("/api/"))return api(req,env,u.pathname.slice(4));
 return new Response(page,{headers:{"content-type":"text/html;charset=utf-8","x-content-type-options":"nosniff"}})}};

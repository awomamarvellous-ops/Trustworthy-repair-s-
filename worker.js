import page from "./index.html";
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"content-type":"application/json"}});
const enc=new TextEncoder();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function sign(msg,secret){const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,enc.encode(msg)))}
function eq(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}
async function authed(req,env){if(!env.ADMIN_SECRET)return false;const t=(req.headers.get("authorization")||"").replace("Bearer ","");const [exp,sig]=t.split(".");
 if(!exp||!sig||+exp<Date.now())return false;return eq(sig,await sign(exp,env.ADMIN_SECRET))}
const clean=(v,n=300)=>String(v??"").trim().slice(0,n);
const last=s=>String(s||"").replace(/\D/g,"").slice(-7);
const ST=["Request submitted","Booking confirmed","Inspection completed","Quote sent","Repair approved","In progress","Completed"];
async function mail(env,to,subject,text){if(!env.RESEND_KEY||!env.MAIL_FROM||!to)return;try{await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_KEY,"content-type":"application/json"},body:JSON.stringify({from:env.MAIL_FROM,to:[to],subject,text})})}catch(e){}}
const owned=async(db,ref,phone)=>{const r=await db.prepare("SELECT * FROM bookings WHERE ref=?").bind(clean(ref,20).toUpperCase()).first();return r&&last(r.phone)===last(phone)?r:null};
async function api(req,env,ctx,path){
 const m=req.method,db=env.DB;
 try{
 if(path==="/bookings"&&m==="POST"){
  const b=await req.json(),ip=req.headers.get("cf-connecting-ip")||"";
  const c=await db.prepare("SELECT COUNT(*) n FROM bookings WHERE ip=? AND created>?").bind(ip,new Date(Date.now()-3600e3).toISOString()).first();
  if(c.n>=5)return J({error:"Too many requests. Try again later."},429);
  const r={name:clean(b.nm,100),phone:clean(b.ph,20),email:clean(b.em,120),equipment:clean(b.eq,80),specific:clean(b.sp,120),fault:clean(b.fa,1000),community:clean(b.co,100),address:clean(b.ad,200),date:clean(b.dt,10),time:clean(b.tm,30)};
  if(!r.name||!r.equipment||!r.specific||!r.fault||!r.community||!r.address||!r.date||!r.time||!/^[+\d][\d\s-]{6,19}$/.test(r.phone))return J({error:"Please complete all required fields."},400);
  const A="ABCDEFGHJKMNPQRSTUVWXYZ23456789";let ref;
  for(let i=0;i<5;i++){ref="TR-"+Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>A[x%31]).join("");
   if(!(await db.prepare("SELECT 1 FROM bookings WHERE ref=?").bind(ref).first()))break}
  await db.prepare("INSERT INTO bookings(ref,name,phone,email,equipment,specific,fault,community,address,pref_date,pref_time,contact_ok,created,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(ref,r.name,r.phone,r.email,r.equipment,r.specific,r.fault,r.community,r.address,r.date,r.time,b.ok?1:0,new Date().toISOString(),ip).run();
  ctx.waitUntil(mail(env,env.ADMIN_EMAIL,"New repair request "+ref,`${r.name} (${r.phone})\n${r.equipment} - ${r.specific}\n${r.fault}\n${r.community}, ${r.address}\nPreferred: ${r.date} ${r.time}`));
  ctx.waitUntil(mail(env,r.email,"We received your request "+ref,`Hello ${r.name},\nYour repair request ${ref} has been received. This is not yet a confirmed appointment. We will contact you to confirm availability and any inspection fee.\nTRUSTWORTH REPAIRS`));
  return J({ref});}
 if(path==="/track"&&m==="POST"){
  const b=await req.json(),o=await owned(db,b.ref,b.phone);if(!o)return J({error:"No match"},404);
  return J({status:o.status,quote_amount:o.quote_amount,quote_msg:o.quote_msg,approval:o.approval||0,fb:!!o.fb_rating});}
 if(path==="/approve"&&m==="POST"){
  const b=await req.json(),o=await owned(db,b.ref,b.phone);
  if(!o||o.status!==3||o.approval)return J({error:"Not available"},400);
  if(b.decision==="yes")await db.prepare("UPDATE bookings SET approval=1,status=4 WHERE ref=?").bind(o.ref).run();
  else await db.prepare("UPDATE bookings SET approval=2 WHERE ref=?").bind(o.ref).run();
  ctx.waitUntil(mail(env,env.ADMIN_EMAIL,`Quote ${b.decision==="yes"?"APPROVED":"DECLINED"} ${o.ref}`,`${o.name} ${o.phone}`));
  return J({ok:true});}
 if(path==="/feedback"&&m==="POST"){
  const b=await req.json(),o=await owned(db,b.ref,b.phone),n=+b.rating;
  if(!o||o.status!==6||o.fb_rating||!(n>=1&&n<=5))return J({error:"Not available"},400);
  await db.prepare("UPDATE bookings SET fb_rating=?,fb_text=? WHERE ref=?").bind(n,clean(b.text,500),o.ref).run();return J({ok:true});}
 const pm=path.match(/^\/photo\/(TR-[A-Z0-9]+)$/);
 if(pm&&m==="POST"){
  if(!env.FILES)return J({error:"Uploads not enabled"},501);
  const o=await owned(db,pm[1],new URL(req.url).searchParams.get("phone"));if(!o||(o.photos||0)>=3)return J({error:"Not allowed"},400);
  const buf=await req.arrayBuffer();if(!buf.byteLength||buf.byteLength>3e6)return J({error:"Photo too large"},400);
  await env.FILES.put(o.ref+"/"+(o.photos||0),buf,{httpMetadata:{contentType:"image/jpeg"}});
  await db.prepare("UPDATE bookings SET photos=COALESCE(photos,0)+1 WHERE ref=?").bind(o.ref).run();return J({ok:true});}
 if(path==="/admin/login"&&m==="POST"){
  const b=await req.json();await new Promise(r=>setTimeout(r,400));
  if(!env.ADMIN_PASSWORD||!env.ADMIN_SECRET)return J({error:"Server not set up: add secrets ADMIN_PASSWORD and ADMIN_SECRET, then redeploy."},500);
  if(!eq(String(b.password||"").trim(),String(env.ADMIN_PASSWORD).trim()))return J({error:"Wrong password"},401);
  const exp=String(Date.now()+8*3600e3);return J({token:exp+"."+await sign(exp,env.ADMIN_SECRET)});}
 if(path.startsWith("/admin")){
  if(!(await authed(req,env)))return J({error:"Unauthorized"},401);
  if(path==="/admin/bookings"&&m==="GET"){
   const {results}=await db.prepare("SELECT ref,name nm,phone ph,email em,equipment eq,specific sp,fault fa,community co,address ad,pref_date dt,pref_time tm,status,notes,created,quote_amount qa,quote_msg qm,approval ap,photos,fb_rating rt,fb_text ft FROM bookings ORDER BY created DESC LIMIT 500").all();
   return J(results);}
  const ph=path.match(/^\/admin\/photo\/(TR-[A-Z0-9]+)\/(\d)$/);
  if(ph&&m==="GET"&&env.FILES){const f=await env.FILES.get(ph[1]+"/"+ph[2]);return f?new Response(f.body,{headers:{"content-type":"image/jpeg"}}):J({error:"none"},404)}
  const mm=path.match(/^\/admin\/bookings\/(TR-[A-Z0-9]+)$/);
  if(mm&&m==="PATCH"){const b=await req.json(),o=await db.prepare("SELECT * FROM bookings WHERE ref=?").bind(mm[1]).first();if(!o)return J({error:"none"},404);
   if(b.status!==undefined){const s=+b.status;if(!(s>=0&&s<=6))return J({error:"bad status"},400);await db.prepare("UPDATE bookings SET status=? WHERE ref=?").bind(s,mm[1]).run();
    ctx.waitUntil(mail(env,o.email,"Update on request "+o.ref,`Hello ${o.name},\nStatus: ${ST[s]}.\nTrack it with your reference ${o.ref} on our website.\nTRUSTWORTH REPAIRS`))}
   if(b.notes!==undefined)await db.prepare("UPDATE bookings SET notes=? WHERE ref=?").bind(clean(b.notes,2000),mm[1]).run();
   if(b.quote_amount!==undefined)await db.prepare("UPDATE bookings SET quote_amount=?,quote_msg=?,approval=0 WHERE ref=?").bind(clean(b.quote_amount,20),clean(b.quote_msg,500),mm[1]).run();
   return J({ok:true});}}
 return J({error:"Not found"},404);
 }catch(e){return J({error:"Server error: "+String(e.message||e).slice(0,120)},500)}}
export default{async fetch(req,env,ctx){const u=new URL(req.url);
 if(u.pathname.startsWith("/api/"))return api(req,env,ctx,u.pathname.slice(4));
 return new Response(page,{headers:{"content-type":"text/html;charset=utf-8","x-content-type-options":"nosniff"}})}};

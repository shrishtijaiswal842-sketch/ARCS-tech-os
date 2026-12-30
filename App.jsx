import logoUrl from "./logo-full.webp";
import {useState,useEffect} from "react";
import {createClient} from "@supabase/supabase-js";
import {Leaf,Menu,X,Gauge,Layers3,Droplets,Download,AlertTriangle} from "lucide-react";

const env=import.meta.env||{};
const db=env.VITE_SUPABASE_URL&&env.VITE_SUPABASE_ANON_KEY?createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY):null;
const GRADES={"Clean HDPE":0,"Mixed Film":12,"High-PVC":22};
const nf=(n,d=0)=>Number(n).toLocaleString("en-IN",{maximumFractionDigits:d});
const sum=(a,k)=>a.reduce((s,b)=>s+Number(b[k]),0);
const yld=b=>b.oil_l/b.plastic_kg*100;
const check=b=>[yld(b)<55&&"Low oil yield",yld(b)>85&&"Yield not believable",b.oil_l*0.85+Number(b.char_kg)>b.plastic_kg&&"Output exceeds input",b.temp_c>530&&"Overheat",b.temp_c<350&&"Temperature too low"].filter(Boolean);
const profit=a=>sum(a,"oil_l")*48+sum(a,"char_kg")*12-sum(a,"plastic_kg")*14-new Set(a.map(b=>new Date(b.created_at).toDateString())).size*8000;
const ago=d=>new Date(Date.now()-d*864e5).toISOString();
const sample=[[2,"Day","Clean HDPE",2000,1340,560,475],[1,"Night","Mixed Film",2000,1060,590,492],[0,"Day","High-PVC",1800,1020,520,498]].map(([d,shift,grade,plastic_kg,oil_l,char_kg,temp_c],i)=>({id:i,created_at:ago(d),shift,grade,plastic_kg,oil_l,char_kg,temp_c}));
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
async function save(filename,data){
  if(window.claude?.use){const d=await window.claude.use("downloads");if(d)await d.save({filename,data});return}
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type:"text/csv"}));a.download=filename;a.click();
}
const blank={shift:"Day",grade:"Clean HDPE",plastic_kg:"",temp_c:"",oil_l:"",char_kg:""};

function Logo({size=36}){return <svg className="logo" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="A.R.C.S. logo"><rect width="64" height="64" rx="16" fill="#070A09"/><path d="M32 7C25 18 15 27 15 40a17 17 0 0 0 34 0C49 27 39 18 32 7Z" fill="#10B981"/><path d="M23 48 32 27l9 21M27 40h10" fill="none" stroke="#070A09" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
const LOGO=logoUrl;
function Metric({label,value,icon:Icon}){return <article className="metric panel"><div className="metric-top"><span>{label}</span><span className="metric-icon green"><Icon size={17}/></span></div><div className="metric-value">{value}</div></article>}

function App(){
  const [role,setRole]=useState(()=>db?"":read("arcs_role",""));
  const [user,setUser]=useState(null),[factory,setFactory]=useState(null),[email,setEmail]=useState("");
  const [batches,setBatches]=useState(()=>db?[]:read("arcs_pro",sample));
  const [page,setPage]=useState("log"),[mobile,setMobile]=useState(false),[msg,setMsg]=useState(""),[f,setF]=useState(blank),[busy,setBusy]=useState(false);

  useEffect(()=>{if(!db)return;const {data}=db.auth.onAuthStateChange((_,s)=>setUser(s?.user||null));return()=>data.subscription.unsubscribe()},[]);
  const reload=async id=>{const {data,error}=await db.from("batches").select("*").eq("factory_id",id).order("created_at");if(error)setMsg(error.message);else setBatches(data)};
  useEffect(()=>{if(!db)return;setFactory(null);setRole("");setBatches([]);if(!user)return;
    db.from("factory_staff").select("role,factories(*)").eq("user_id",user.id).maybeSingle().then(({data,error})=>{
      if(error||!data)return setMsg(error?error.message:"This email is not added to a factory yet.");
      setRole(data.role);setFactory(data.factories);reload(data.factories.id)})},[user?.id]);
  useEffect(()=>{if(!db)write("arcs_pro",batches)},[batches]);

  const login=r=>{write("arcs_role",r);setRole(r);setPage("log");setMsg("")};
  const logout=async()=>{setMsg("");if(db)await db.auth.signOut();else login("")};
  const signIn=async e=>{e.preventDefault();const {error}=await db.auth.signInWithOtp({email,options:{shouldCreateUser:false}});setMsg(error?error.message:"Check your email for the sign-in link.")};
  const submit=async e=>{e.preventDefault();setBusy(true);
    const b={shift:f.shift,grade:f.grade,plastic_kg:+f.plastic_kg,temp_c:+f.temp_c,oil_l:+f.oil_l,char_kg:+f.char_kg};
    if(db){const {error}=await db.from("batches").insert({...b,factory_id:factory.id});if(error){setBusy(false);return setMsg(error.message)}await reload(factory.id)}
    else setBatches(a=>[...a,{...b,id:Date.now(),created_at:ago(0)}]);
    const x=check(b),kg=Math.ceil(b.plastic_kg*GRADES[b.grade]/100)/10;
    setMsg((x.length?"Flagged: "+x.join(", ")+".":"Batch passed the checks.")+(kg?` Scrubber: ${kg} kg NaOH (assumed PVC level; lab-test and watch pH).`:""));
    setF({...blank,shift:f.shift});setBusy(false)};

  if(!role)return <div className="content" style={{maxWidth:420,margin:"0 auto"}}><section className="panel form-panel">
    <img src={LOGO} alt="A.R.C.S. Technologies: innovate, purify, sustain" style={{width:"100%",borderRadius:12}}/><h3>Sign in</h3>
    {db?(user?<button className="outline-btn" onClick={logout}>Log out</button>:<form onSubmit={signIn}><label>Work email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><button className="primary-btn">Email me a sign-in link</button></form>)
      :<><p className="muted">Demo accounts, no password.</p>{["owner","manager","supervisor"].map(r=><p key={r}><button className="primary-btn" onClick={()=>login(r)}>Continue as {r}</button></p>)}</>}
    <p role="status">{msg}</p></section></div>;

  const owner=role==="owner",flagged=batches.filter(b=>check(b).length).length;
  const nav=[["log","Log batch",Layers3],["batches","Batches",Droplets],...(owner?[["report","Owner report",Gauge]]:[])];
  const csv=()=>save("arcs-batches.csv",["date,shift,grade,plastic_kg,temp_c,oil_l,char_kg,check",...batches.map(b=>[b.created_at,b.shift,b.grade,b.plastic_kg,b.temp_c,b.oil_l,b.char_kg,check(b).join(" / ")||"Passed"].join())].join("\n"));
  const today=batches.filter(b=>new Date(b.created_at).toDateString()===new Date().toDateString());
  const text=`A.R.C.S. daily report\nPlastic: ${nf(sum(today,"plastic_kg"))} kg\nOil: ${nf(sum(today,"oil_l"))} L\nEst. net: ₹${nf(profit(today))}\nFlagged batches: ${today.filter(b=>check(b).length).length}`;
  return <div className="app-shell">
    <aside className={"sidebar "+(mobile?"mobile-open":"")}>
      <div className="brand"><img src={LOGO} alt="A.R.C.S. Technologies" style={{width:170,borderRadius:8}}/><button className="mobile-close" aria-label="Close menu" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <nav>{nav.map(([id,label,Icon])=><button key={id} className={page===id?"active":""} onClick={()=>{setPage(id);setMobile(false);setMsg("")}}><Icon size={17}/><span>{label}</span></button>)}</nav>
      <button className="side-link" onClick={logout}><X size={17}/>Log out</button>
    </aside>
    <main className="main">
      <header className="topbar"><button className="hamburger" aria-label="Menu" onClick={()=>setMobile(true)}><Menu/></button><div className="crumb">{factory?.facility||"DEMO PLANT"} <span>/</span> {role.toUpperCase()}</div><button className="outline-btn" onClick={logout}>Log out</button></header>
      <div className="content">
        {!db&&<p className="muted">Demo data, saved only on this device.</p>}
        {page==="log"&&<section className="panel form-panel"><div className="eyebrow">SHIFT LOGBOOK</div><h3>Log a batch</h3><form onSubmit={submit}>
          {[["shift","Shift",["Day","Night"]],["grade","Feedstock",Object.keys(GRADES)]].map(([k,l,o])=><label key={k}>{l}<select value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}>{o.map(v=><option key={v}>{v}</option>)}</select></label>)}
          {[["plastic_kg","Plastic (kg)",1],["temp_c","Reactor temperature (°C)",0],["oil_l","Bio-oil (L)",0],["char_kg","Carbon char (kg)",0]].map(([k,l,m])=><label key={k}>{l}<input type="number" required min={m} step="any" value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}
          <button className="primary-btn" disabled={busy}>Save and check</button></form><p role="status">{msg}</p></section>}
        {page==="batches"&&<section className="panel"><div className="panel-head"><h3>Batch register</h3>{role!=="supervisor"&&<button className="outline-btn" onClick={csv}><Download size={15}/>CSV</button>}</div>
          <div className="table-scroll"><table><thead><tr>{["Date","Shift","Feedstock","Input kg","Oil L","Yield","Check"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{[...batches].reverse().map(b=>{const x=check(b);return <tr key={b.id}><td>{new Date(b.created_at).toLocaleDateString("en-IN")}</td><td>{b.shift}</td><td>{b.grade}</td><td>{nf(b.plastic_kg)}</td><td>{nf(b.oil_l)}</td><td>{yld(b).toFixed(1)}%</td><td><span className={"pill "+(x.length?"amber":"green")}>{x.join(", ")||"Passed"}</span></td></tr>})}</tbody></table></div></section>}
        {page==="report"&&owner&&<><div className="metric-grid"><Metric label="Plastic processed" value={nf(sum(batches,"plastic_kg"))+" kg"} icon={Layers3}/><Metric label="Bio-oil" value={nf(sum(batches,"oil_l"))+" L"} icon={Droplets}/><Metric label="Est. net profit" value={"₹"+nf(profit(batches))} icon={Gauge}/><Metric label="Flagged batches" value={flagged} icon={AlertTriangle}/></div>
          <p className="muted">Estimate uses plastic ₹14/kg, oil ₹48/L, char ₹12/kg and ₹8,000 per operating day.</p>
          <a className="primary-btn" target="_blank" rel="noreferrer" href={"https://wa.me/?text="+encodeURIComponent(text)}>Send today's report on WhatsApp</a></>}
      </div>
    </main>
  </div>;
}
export default App;

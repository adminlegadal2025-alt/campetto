import express from "express";
import session from "express-session";
import SQLiteStoreFactory from "connect-sqlite3";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "campetto.json");
const SQLiteStore = SQLiteStoreFactory(session);
const isProd = process.env.NODE_ENV === "production";
if (isProd && !process.env.SESSION_SECRET) throw new Error("Imposta SESSION_SECRET in produzione.");

app.set("trust proxy", 1);
app.use(express.json({limit:"8mb"}));
app.use(session({
  store: new SQLiteStore({db:"sessions.sqlite",dir:path.join(__dirname,"data")}),
  secret: process.env.SESSION_SECRET || "solo-sviluppo-cambia-questa-chiave",
  resave:false, saveUninitialized:false,
  cookie:{httpOnly:true, sameSite:"lax", secure:isProd, maxAge:1000*60*60*24*14}
}));
app.use(express.static(path.join(__dirname,"public")));

function readState(){
  try { return JSON.parse(fs.readFileSync(DATA_FILE,"utf8")); }
  catch { return {users:[],teams:[],matches:[],settings:{season:"Stagione 2026/27"}}; }
}
function writeState(s){fs.mkdirSync(path.dirname(DATA_FILE),{recursive:true});fs.writeFileSync(DATA_FILE,JSON.stringify(s,null,2));}
function publicUser(u, includeEmail=false){const {passwordHash,email,...safe}=u;return includeEmail?{...safe,email}:safe;}
function currentUser(req){return readState().users.find(u=>u.id===req.session.userId)||null;}
function auth(req,res,next){const u=currentUser(req);if(!u)return res.status(401).json({error:"Accedi per continuare"});req.user=u;next();}
function admin(req,res,next){if(req.user.role!=="admin")return res.status(403).json({error:"Operazione riservata all'amministratore"});next();}

function init(){
  const s=readState();
  if(!s.users.some(u=>u.email==="admin@calciohub.it")){
    if(!process.env.ADMIN_PASSWORD) {
      console.warn("ADMIN_PASSWORD non impostata: account admin non creato. Configurala e riavvia.");
    } else {
      s.users.push({id:randomUUID(),name:"Admin",email:"admin@calciohub.it",passwordHash:bcrypt.hashSync(process.env.ADMIN_PASSWORD,12),role:"admin",position:"POR",photo:"",teamId:"",stats:{pace:72,shoot:65,pass:76,dribble:70,defend:72,physical:78},rating:7.2,games:0,goals:0,assists:0});
      writeState(s);
    }
  }
  if(!fs.existsSync(DATA_FILE))writeState(s);
}
init();

app.post("/api/register",async(req,res)=>{
  const name=String(req.body.name||"").trim(),email=String(req.body.email||"").trim().toLowerCase(),password=String(req.body.password||"");
  if(name.length<2||name.length>40)return res.status(400).json({error:"Il nome deve contenere da 2 a 40 caratteri"});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"Email non valida"});
  if(password.length<10)return res.status(400).json({error:"La password deve contenere almeno 10 caratteri"});
  const s=readState();if(s.users.some(u=>u.email===email))return res.status(409).json({error:"Email già registrata"});
  const u={id:randomUUID(),name,email,passwordHash:await bcrypt.hash(password,12),role:"player",position:"CEN",photo:"",teamId:"",stats:{pace:60,shoot:60,pass:60,dribble:60,defend:60,physical:60},rating:6,games:0,goals:0,assists:0};
  s.users.push(u);writeState(s);req.session.userId=u.id;res.status(201).json({user:publicUser(u)});
});
app.post("/api/login",async(req,res)=>{
  const email=String(req.body.email||"").trim().toLowerCase(),password=String(req.body.password||"");
  const u=readState().users.find(x=>x.email===email);
  if(!u||!await bcrypt.compare(password,u.passwordHash||""))return res.status(401).json({error:"Email o password non corrette"});
  req.session.userId=u.id;res.json({user:publicUser(u)});
});
app.post("/api/logout",(req,res)=>req.session.destroy(()=>{res.clearCookie("connect.sid");res.json({ok:true});}));
app.get("/api/state",(req,res)=>{
  const s=readState(),u=currentUser(req);
  res.json({state:{...s,users:s.users.map(x=>publicUser(x,u?.role==="admin"))},currentUserId:u?.id||null});
});
app.put("/api/state",auth,admin,(req,res)=>{
  const incoming=req.body;
  if(!incoming||!Array.isArray(incoming.users)||!Array.isArray(incoming.teams)||!Array.isArray(incoming.matches))return res.status(400).json({error:"Dati non validi"});
  const old=readState();
  const usersById=new Map(old.users.map(u=>[u.id,u]));
  const nextUsers=incoming.users.map(u=>{
    const existing=usersById.get(u.id);
    if(!existing)return null;
    return {...existing,name:String(u.name||existing.name).slice(0,40),role:existing.role,position:u.position,photo:u.photo||"",teamId:u.teamId||"",stats:u.stats||existing.stats,rating:u.rating,games:u.games,goals:u.goals,assists:u.assists};
  });
  if(nextUsers.some(x=>!x))return res.status(400).json({error:"Non puoi creare account dal pannello dati"});
  writeState({...old,teams:incoming.teams,matches:incoming.matches,users:nextUsers,settings:incoming.settings||old.settings});
  res.json({ok:true});
});
app.put("/api/profile",auth,(req,res)=>{
  const s=readState(),u=s.users.find(x=>x.id===req.user.id);
  const name=String(req.body.name||u.name).trim();
  const position=String(req.body.position||u.position);
  const photo=String(req.body.photo||"");
  if(name.length<2||name.length>40)return res.status(400).json({error:"Nome non valido"});
  if(!["POR","DIF","CEN","ATT"].includes(position))return res.status(400).json({error:"Ruolo non valido"});
  if(photo.length>2_500_000)return res.status(413).json({error:"Immagine troppo grande"});
  if(photo && !/^data:image\/(jpeg|png|webp);base64,/.test(photo))return res.status(400).json({error:"Formato immagine non valido"});
  u.name=name;u.position=position;u.teamId=String(req.body.teamId||"");u.photo=photo;
  writeState(s);res.json(publicUser(u));
});
app.get("/api/health",(_req,res)=>res.json({ok:true}));
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`CAMPETTO server attivo sulla porta ${PORT}`));

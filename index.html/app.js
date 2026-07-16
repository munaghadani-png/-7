import { SHEET_CSV_URL, firebaseConfig } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getFirestore, collection, query, where, orderBy, onSnapshot } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const els={
 search:document.getElementById("searchInput"),category:document.getElementById("categoryFilter"),
 type:document.getElementById("typeFilter"),clear:document.getElementById("clearFilters"),
 grid:document.getElementById("filesGrid"),loading:document.getElementById("loading"),
 empty:document.getElementById("empty"),error:document.getElementById("error"),count:document.getElementById("count")
};
let files=[];

const firebaseReady = !firebaseConfig.apiKey.includes("YOUR_");

if(firebaseReady){
 const app=initializeApp(firebaseConfig);
 const db=getFirestore(app);
 const q=query(collection(db,"files"),where("isPublished","==",true),orderBy("createdAt","desc"));
 onSnapshot(q,s=>{files=s.docs.map(d=>({id:d.id,...d.data()}));finish();},e=>fallbackSheet(e));
}else{
 fallbackSheet();
}

async function fallbackSheet(firebaseError){
 try{
   const r=await fetch(SHEET_CSV_URL);
   if(!r.ok) throw new Error("تعذر قراءة Google Sheets");
   const text=await r.text();
   const rows=parseCSV(text);
   if(rows.length<2) throw new Error("الجدول فارغ");
   const headers=rows[0].map(x=>x.trim());
   files=rows.slice(1).filter(r=>r.some(Boolean)).map(row=>{
     const o={}; headers.forEach((h,i)=>o[h]=row[i]||"");
     return {
       title:o["اسم الملف"]||o["العنوان"]||o["title"]||"",
       description:o["الوصف"]||o["description"]||"",
       category:o["القسم"]||o["category"]||"ملفات متنوعة",
       type:(o["النوع"]||o["type"]||"PDF").toUpperCase(),
       fileUrl:o["رابط الملف"]||o["الرابط"]||o["fileUrl"]||"#",
       coverUrl:o["صورة الغلاف"]||o["الغلاف"]||o["coverUrl"]||"",
       isPublished:String(o["الحالة"]||o["isPublished"]||"true").toLowerCase()!=="false",
       createdAt:o["تاريخ النشر"]||o["التاريخ"]||o["createdAt"]||""
     }
   }).filter(x=>x.isPublished);
   finish();
 }catch(e){
   els.loading.classList.add("hidden");els.error.classList.remove("hidden");
   els.error.textContent="تعذر تحميل البيانات. تأكدي من نشر Google Sheets بصيغة CSV أو أضيفي إعدادات Firebase في config.js.";
 }
}

function finish(){
 els.loading.classList.add("hidden");
 [...new Set(files.map(f=>f.category).filter(Boolean))].forEach(c=>{
   const o=document.createElement("option");o.textContent=c;o.value=c;els.category.appendChild(o);
 });
 render();
}
function render(){
 const term=norm(els.search.value),cat=els.category.value,type=els.type.value;
 const list=files.filter(f=>(!term||norm(f.title+" "+f.description).includes(term))&&(!cat||f.category===cat)&&(!type||f.type===type));
 els.grid.innerHTML="";els.count.textContent=`${list.length} ملف`;
 els.empty.classList.toggle("hidden",list.length!==0);
 list.forEach(f=>{
   const a=document.createElement("article");a.className="card";
   a.innerHTML=`${f.coverUrl?`<img class="cover" src="${esc(f.coverUrl)}" alt="">`:`<div class="cover placeholder">📄</div>`}
   <div class="card-body"><div class="badges"><span class="badge">${html(f.category)}</span><span class="badge">${html(f.type)}</span></div>
   <h3>${html(f.title||"ملف تعليمي")}</h3><p>${html(f.description||"")}</p>
   <div class="actions"><a class="open" href="${esc(f.fileUrl)}" target="_blank">فتح</a><a class="download" href="${esc(f.fileUrl)}" target="_blank" download>تحميل</a></div></div>`;
   els.grid.appendChild(a);
 });
}
els.search.addEventListener("input",render);els.category.addEventListener("change",render);els.type.addEventListener("change",render);
els.clear.addEventListener("click",()=>{els.search.value="";els.category.value="";els.type.value="";render();});
function norm(s){return String(s||"").toLowerCase().replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").trim()}
function html(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
function esc(s){return html(s)}
function parseCSV(text){const rows=[];let row=[],cell="",q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c=='"'&&q&&n=='"'){cell+='"';i++;}else if(c=='"'){q=!q;}else if(c==','&&!q){row.push(cell);cell="";}else if((c=='\n'||c=='\r')&&!q){if(c=='\r'&&n=='\n')i++;row.push(cell);rows.push(row);row=[];cell="";}else cell+=c;}if(cell.length||row.length){row.push(cell);rows.push(row)}return rows}

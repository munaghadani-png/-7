import { firebaseConfig } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { getFirestore,collection,addDoc,doc,updateDoc,deleteDoc,query,orderBy,onSnapshot,serverTimestamp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";
import { getStorage,ref,uploadBytesResumable,getDownloadURL,deleteObject } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-storage.js";

if(firebaseConfig.apiKey.includes("YOUR_")){
 document.body.innerHTML='<main class="container admin-main"><section class="panel auth"><h1>يلزم إضافة إعدادات Firebase</h1><p>افتحي ملف config.js والصقي بيانات firebaseConfig فقط.</p><a class="primary" href="index.html">العودة للموقع</a></section></main>';
 throw new Error("Firebase config missing");
}

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),storage=getStorage(app);
const $=id=>document.getElementById(id);
let cache=[],unsub=null;
const allowed=["pdf","docx","pptx","xlsx","jpg","jpeg","png","mp4","zip"],max=50*1024*1024;

onAuthStateChanged(auth,u=>{
 $("loginSection").classList.toggle("hidden",!!u);$("dashboard").classList.toggle("hidden",!u);
 if(u){$("adminEmail").textContent=u.email;subscribe()}else if(unsub){unsub();unsub=null}
});

$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault();try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value)}
 catch(err){msg($("loginMessage"),"بيانات الدخول غير صحيحة أو Firebase غير مفعّل.","error")}
});
$("logoutBtn").onclick=()=>signOut(auth);

$("uploadForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const id=$("editingId").value,file=$("resource").files[0],cover=$("cover").files[0],existing=cache.find(x=>x.id===id);
 if(!id&&!file)return msg($("uploadMessage"),"اختاري الملف التعليمي.","error");
 try{
  if(file)validate(file,$("type").value);
  if(cover&&(!["jpg","jpeg","png"].includes(ext(cover.name))||cover.size>5*1024*1024))throw new Error("غلاف غير صالح.");
  $("submitBtn").disabled=true;
  let fileUrl=existing?.fileUrl||"",filePath=existing?.filePath||"",coverUrl=existing?.coverUrl||"",coverPath=existing?.coverPath||"";
  if(file){const x=await upload(file,`resources/${auth.currentUser.uid}/${Date.now()}-${clean(file.name)}`,0,75);fileUrl=x.url;filePath=x.path}
  if(cover){const x=await upload(cover,`covers/${auth.currentUser.uid}/${Date.now()}-${clean(cover.name)}`,file?75:0,95);coverUrl=x.url;coverPath=x.path}
  const data={title:$("title").value.trim(),description:$("description").value.trim(),category:$("category").value,type:$("type").value,
  isPublished:$("published").checked,fileUrl,filePath,coverUrl,coverPath,ownerUid:auth.currentUser.uid,updatedAt:serverTimestamp()};
  if(id){await updateDoc(doc(db,"files",id),data);msg($("uploadMessage"),"تم التعديل.","success")}
  else{data.createdAt=serverTimestamp();await addDoc(collection(db,"files"),data);msg($("uploadMessage"),"تم النشر.","success")}
  reset();
 }catch(err){msg($("uploadMessage"),err.message||"حدث خطأ.","error")}
 finally{$("submitBtn").disabled=false;$("progressWrap").classList.add("hidden")}
});

function subscribe(){unsub=onSnapshot(query(collection(db,"files"),orderBy("createdAt","desc")),s=>{cache=s.docs.map(d=>({id:d.id,...d.data()}));draw()})}
function draw(){
 $("tableBody").innerHTML="";$("adminCount").textContent=cache.length;
 cache.forEach(f=>{const tr=document.createElement("tr");tr.innerHTML=`<td>${h(f.title)}</td><td>${h(f.category)}</td><td>${f.isPublished?"ظاهر":"مخفي"}</td>
 <td><div class="table-actions"><button data-a="edit" data-id="${f.id}">تعديل</button><button data-a="toggle" data-id="${f.id}">${f.isPublished?"إخفاء":"إظهار"}</button><button data-a="copy" data-id="${f.id}">نسخ الرابط</button><button data-a="delete" data-id="${f.id}">حذف</button></div></td>`;$("tableBody").appendChild(tr)});
}
$("tableBody").onclick=async e=>{
 const b=e.target.closest("button");if(!b)return;const f=cache.find(x=>x.id===b.dataset.id);if(!f)return;
 if(b.dataset.a==="edit"){ $("editingId").value=f.id;$("title").value=f.title;$("description").value=f.description;$("category").value=f.category;$("type").value=f.type;$("published").checked=f.isPublished;$("formTitle").textContent="تعديل الملف";$("cancelEdit").classList.remove("hidden");scrollTo(0,100)}
 if(b.dataset.a==="toggle")await updateDoc(doc(db,"files",f.id),{isPublished:!f.isPublished,updatedAt:serverTimestamp()});
 if(b.dataset.a==="copy"){await navigator.clipboard.writeText(f.fileUrl);msg($("uploadMessage"),"تم نسخ الرابط.","success")}
 if(b.dataset.a==="delete"&&confirm("حذف الملف نهائيًا؟")){await deleteDoc(doc(db,"files",f.id));if(f.filePath)try{await deleteObject(ref(storage,f.filePath))}catch{}if(f.coverPath)try{await deleteObject(ref(storage,f.coverPath))}catch{}}
};
$("cancelEdit").onclick=reset;
function reset(){$("uploadForm").reset();$("editingId").value="";$("published").checked=true;$("formTitle").textContent="إضافة ملف جديد";$("cancelEdit").classList.add("hidden")}
function validate(f,t){const x=ext(f.name);if(!allowed.includes(x))throw new Error("نوع الملف غير مسموح.");if(f.size>max)throw new Error("الملف أكبر من 50MB.");const normalized=x==="jpeg"?"JPG":x.toUpperCase();if(normalized!==t)throw new Error("نوع الملف المختار لا يطابق الامتداد.")}
function upload(file,path,start,end){return new Promise((res,rej)=>{const task=uploadBytesResumable(ref(storage,path),file);task.on("state_changed",s=>{const p=Math.round(start+(s.bytesTransferred/s.totalBytes)*(end-start));$("progressWrap").classList.remove("hidden");$("progressBar").style.width=p+"%";$("progressPercent").textContent=p+"%";$("progressText").textContent="جارٍ الرفع";},rej,async()=>res({url:await getDownloadURL(task.snapshot.ref),path:task.snapshot.ref.fullPath}))})}
function msg(el,t,c){el.textContent=t;el.className="message "+c}
function ext(n){return n.split(".").pop().toLowerCase()}function clean(n){return n.replace(/[^\w.\-]+/g,"-")}function h(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}

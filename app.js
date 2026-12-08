const $=id=>document.getElementById(id);let tokenClient=null,accessToken=null,filesCache=[];
// Compatibility aliases for cached/older render fragments; keep these synchronized in render().
let visibleFiles=[],moreButton='';

const VV_SUPABASE_URL='https://tpzyblmvdvbsecelmlag.supabase.co';
let vvSupabase=null,vvCurrentUser=null,vvCurrentAccess=null,vvSessionRun=0;
const vvSay=t=>{const e=document.getElementById('vvAuthStatus');if(e)e.textContent=t};
let vvSdkPromise=null;
async function vvEnsureSdk(){
 if(window.supabase?.createClient)return true;
 if(!vvSdkPromise)vvSdkPromise=(async()=>{
  for(const src of ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2','https://unpkg.com/@supabase/supabase-js@2']){
   try{await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.appendChild(s)});if(window.supabase?.createClient)return true}catch(e){}
  }
  throw Error('โหลด Supabase SDK ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตหรือส่วนขยายบล็อกสคริปต์');
 })();
 return vvSdkPromise;
}
async function vvInitClient(){
 const key=window.VV_CONFIG?.supabasePublishableKey||'';
 if(!key){vvSay('ยังไม่ได้ตั้งค่า Supabase Publishable key ใน GitHub Repository Variables');return false}
 try{await vvEnsureSdk()}catch(e){vvSay(e.message);return false}
 if(vvSupabase)return true;
 // Handle the PKCE callback explicitly so OAuth exchange errors are visible to the user.
 vvSupabase=window.supabase.createClient(VV_SUPABASE_URL,key,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 vvSupabase.auth.onAuthStateChange((event,session)=>{if(event!=='INITIAL_SESSION')setTimeout(()=>vvHandleSession(session),0)});
 const callbackUrl=new URL(window.location.href);
 const oauthError=callbackUrl.searchParams.get('error_description')||callbackUrl.searchParams.get('error');
 if(oauthError){vvSay('Google Login ส่งกลับข้อผิดพลาด: '+oauthError);callbackUrl.searchParams.delete('error');callbackUrl.searchParams.delete('error_description');callbackUrl.searchParams.delete('error_code');history.replaceState({},document.title,callbackUrl.pathname+callbackUrl.search+callbackUrl.hash);return false}
 const authCode=callbackUrl.searchParams.get('code');
 if(authCode){
  vvSay('ได้รับรหัสจาก Google แล้ว · กำลังยืนยัน Session…');
  const exchange=await Promise.race([vvSupabase.auth.exchangeCodeForSession(authCode),new Promise((_,reject)=>setTimeout(()=>reject(new Error('หมดเวลารอแลก OAuth code (15 วินาที)')),15000))]);
  if(exchange.error){vvSay('ยืนยัน Google Login ไม่สำเร็จ: '+exchange.error.message);return false}
  callbackUrl.searchParams.delete('code');
  history.replaceState({},document.title,callbackUrl.pathname+callbackUrl.search+callbackUrl.hash);
 }
 const sessionCheck=await Promise.race([vvSupabase.auth.getSession(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('หมดเวลารอ Supabase Session (12 วินาที) · ตรวจสอบอินเทอร์เน็ตหรือการตั้งค่า Supabase URL')),12000))]);
 const {data,error}=sessionCheck;
 if(error){vvSay('อ่านสถานะ Login ไม่สำเร็จ: '+error.message);return false}
 await vvHandleSession(data.session);
 return true;
}
async function vvHandleSession(session){
 const run=++vvSessionRun;
 const signout=document.getElementById('vvSignOut'),admin=document.getElementById('vvAdminPanel'),driveConnect=document.getElementById('topConnect');
 vvCurrentUser=session?.user||null;
 if(!vvCurrentUser){vvCurrentAccess=null;if(driveConnect)driveConnect.disabled=true;document.querySelectorAll('.vv-locked').forEach(e=>e.classList.add('vv-locked'));if(signout)signout.hidden=true;if(admin)admin.hidden=true;vvSay('ยังไม่ได้เข้าสู่ระบบ · กรุณาเข้าสู่ระบบด้วย Google');return}
 if(signout)signout.hidden=false;
 vvSay('ตรวจสอบสิทธิ์สมาชิก…');
 const {data,error}=await vvSupabase.from('vv_users').select('email,role,status').eq('user_id',vvCurrentUser.id).maybeSingle();
 if(run!==vvSessionRun)return;
 if(error){vvSay('ตรวจสอบสิทธิ์ไม่สำเร็จ: '+error.message);return}
 vvCurrentAccess=data;
 if(!data){vvSay('ไม่พบข้อมูลสมาชิกในระบบ กรุณาติดต่อเจ้าของ VideoVault');return}
 if(data.status!=='approved'){if(driveConnect)driveConnect.disabled=true;document.querySelectorAll('.vv-locked').forEach(e=>e.classList.add('vv-locked'));if(admin)admin.hidden=true;vvSay(data.status==='blocked'?'บัญชีนี้ถูกระงับการใช้งาน':'บัญชีรอเจ้าของอนุมัติ · '+(data.email||''));return}
 document.querySelectorAll('.vv-locked').forEach(e=>e.classList.remove('vv-locked'));if(driveConnect)driveConnect.disabled=false;
 vvSay('เข้าสู่ระบบแล้ว: '+(data.email||vvCurrentUser.email)+' · '+(data.role==='admin'?'Admin':'สมาชิกที่อนุมัติแล้ว'));
 if(data.role==='admin'){if(admin)admin.hidden=false;vvLoadMembers()}else if(admin)admin.hidden=true;
}
async function vvOAuth(){
 if(!vvSupabase&&!await vvInitClient())return;
 const {error}=await vvSupabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:'https://minkpack.github.io/videovault/'}});
 if(error)vvSay('เข้าสู่ระบบไม่สำเร็จ: '+error.message);
}
async function vvEmailLogin(){
 if(!vvSupabase&&!await vvInitClient())return;
 const email=prompt('กรอกอีเมลเพื่อรับลิงก์เข้าสู่ระบบ');if(!email)return;
 const {error}=await vvSupabase.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:location.origin+location.pathname}});
 vvSay(error?'ส่งลิงก์ไม่สำเร็จ: '+error.message:'ส่งลิงก์เข้าสู่ระบบไปที่ '+email+' แล้ว กรุณาตรวจสอบอีเมล');
}
async function vvSignOut(){if(vvSupabase)await vvSupabase.auth.signOut()}
async function vvLoadMembers(){
 const box=document.getElementById('vvMembers');if(!box||!vvSupabase)return;
 const {data,error}=await vvSupabase.from('vv_users').select('user_id,email,role,status,created_at').order('created_at',{ascending:false});
 if(error){box.textContent='โหลดรายชื่อไม่สำเร็จ: '+error.message;return}
 if(!data?.length){box.textContent='ยังไม่มีสมาชิก';return}
 box.innerHTML=data.map(u=>'<div class="vv-member"><div><b>'+esc(u.email)+'</b><div class="muted">'+esc(u.role)+' · '+esc(u.status)+'</div></div><div>'+(u.user_id===vvCurrentUser.id?'<span class="muted">บัญชีของคุณ</span>':(u.status==='approved'?'<button class="secondary" data-vv-action="member-status" data-user-id="'+esc(u.user_id)+'" data-status="blocked">ระงับ</button>':'<button data-vv-action="member-status" data-user-id="'+esc(u.user_id)+'" data-status="approved">อนุมัติ</button><button class="secondary" data-vv-action="member-status" data-user-id="'+esc(u.user_id)+'" data-status="blocked">ระงับ</button>'))+'</div></div>').join('');
}
window.vvSetMemberStatus=async(id,status)=>{
 if(!vvSupabase||vvCurrentAccess?.role!=='admin'||id===vvCurrentUser.id)return;
 const {error}=await vvSupabase.from('vv_users').update({status,approved_at:status==='approved'?new Date().toISOString():null,approved_by:vvCurrentUser.id,updated_at:new Date().toISOString()}).eq('user_id',id);
 if(error){vvSay('เปลี่ยนสถานะไม่สำเร็จ: '+error.message);return}
 vvSay('อัปเดตสถานะสมาชิกแล้ว');vvLoadMembers();
};

const say=t=>$('status').textContent=t;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dateToLocalInput(d){const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())}
function parseStoredDate(s){if(!s)return null;const d=new Date(s);return Number.isNaN(d.getTime())?null:d}
function parseSearchDate(value){const s=String(value||'').trim();if(!s)return '';const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return null;const day=Number(m[1]),month=Number(m[2]),year=Number(m[3]),d=new Date(Date.UTC(year,month-1,day));if(d.getUTCFullYear()!==year||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0')}
function displayStoredDate(s){const d=parseStoredDate(s);return d?dateToLocalInput(d).replace('T',' '):'ไม่ทราบวันต้นฉบับ'}
function sourceDateLabel(origin){const labels={movie_create_date:'วันที่สร้างใน metadata ของวิดีโอ',track_create_date:'วันที่สร้างใน metadata ของแทร็ก',media_create_date:'วันที่สร้างใน metadata ของสื่อ',movie_modify_date:'วันที่แก้ไขใน metadata ของวิดีโอ',track_modify_date:'วันที่แก้ไขใน metadata ของแทร็ก',media_modify_date:'วันที่แก้ไขใน metadata ของสื่อ',manual:'ผู้ใช้ระบุเอง',unknown:'ไม่พบวันที่ใน metadata ของคลิป'};return labels[origin]||'ไม่ทราบแหล่งที่มา'}
async function readMp4DateMetadata(file){
 if(!/\.(mp4|mov)$/i.test(file.name))return null;
 const read=async(start,len)=>new DataView(await file.slice(start,start+len).arrayBuffer());
 const u64=(v,o)=>{const hi=v.getUint32(o),lo=v.getUint32(o+4);return hi*4294967296+lo};
 const names={mvhd:'movie',tkhd:'track',mdhd:'media'};
 const found=[];
 const containers=new Set(['moov','trak','mdia','minf','stbl','edts','dinf','udta','mvex']);
 async function walk(start,end,depth=0){
  if(depth>8)return;
  let p=start;
  while(p+8<=end){
   const h=await read(p,8);let size=h.getUint32(0),type=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7)),head=8;
   if(size===1){if(p+16>end)break;size=u64(await read(p+8,8),0);head=16}
   else if(size===0)size=end-p;
   if(!Number.isFinite(size)||size<head||p+size>end)break;
   const payload=p+head,boxEnd=p+size;
   if(names[type]){
    const v=await read(payload,Math.min(24,size-head)),version=v.getUint8(0);
    const creationOffset=4,modifyOffset=version===1?12:8;
    const readDate=off=>{if(off+(version===1?8:4)>v.byteLength)return null;const sec=version===1?u64(v,off):v.getUint32(off);if(!sec||sec<=2082844800)return null;const d=new Date((sec-2082844800)*1000);return Number.isNaN(d.getTime())?null:d.toISOString()};
    const create=readDate(creationOffset),modify=readDate(modifyOffset),group=names[type];
    if(create)found.push({date:create,origin:group+'_create_date',rank:group==='movie'?1:group==='media'?2:3});
    if(modify)found.push({date:modify,origin:group+'_modify_date',rank:group==='movie'?4:group==='media'?5:6});
   }
   if(containers.has(type))await walk(payload,boxEnd,depth+1);
   else if(type==='meta'&&payload+4<=boxEnd)await walk(payload+4,boxEnd,depth+1);
   p+=size;
  }
 }
 let pos=0;
 while(pos+8<=file.size){
  const h=await read(pos,8);let size=h.getUint32(0),type=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7)),head=8;
  if(size===1){if(pos+16>file.size)break;size=u64(await read(pos+8,8),0);head=16}
  else if(size===0)size=file.size-pos;
  if(!Number.isFinite(size)||size<head||pos+size>file.size)break;
  if(type==='moov')await walk(pos+head,pos+size);
  pos+=size;
 }
 if(!found.length)return null;
 found.sort((a,b)=>a.rank-b.rank);
 return found[0];
}
function initGoogle(){
 const id=localStorage.getItem('vvClientId');
 if(!id){say('ยังไม่ได้ตั้งค่า Google OAuth Client ID');return false}
 if(!window.google?.accounts?.oauth2){setTimeout(initGoogle,400);return false}
 tokenClient=google.accounts.oauth2.initTokenClient({client_id:id,scope:'https://www.googleapis.com/auth/drive.file',callback:async r=>{
  if(r.error){say('เชื่อมต่อไม่สำเร็จ กรุณากดเชื่อมต่ออีกครั้ง');return}
  accessToken=r.access_token;say('เชื่อมต่อ Google Drive แล้ว');await loadFiles(false)
 }});
 return true;
}
async function connectDrive(){
 let id=localStorage.getItem('vvClientId');
 if(!id){id=prompt('กรอก Google OAuth Client ID (ตั้งค่าครั้งเดียวบนอุปกรณ์นี้)');if(!id)return;id=id.trim();if(!id)return;localStorage.setItem('vvClientId',id)}
 if(!initGoogle()){setTimeout(connectDrive,500);return}
 tokenClient.requestAccessToken({prompt:''});
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-vv-action]');if(!button)return;
 const action=button.dataset.vvAction;
 if(action==='member-status')vvSetMemberStatus(button.dataset.userId,button.dataset.status);
 else if(action==='play'){const slot=Number(button.dataset.screen)||1;vvPickedVideos[slot]=button.dataset.fileId;render();playFile(button.dataset.fileId,slot);}
 else if(action==='pick-screen'){const slot=Number(button.dataset.screen),fileId=button.dataset.fileId;vvPickedVideos[slot]=vvPickedVideos[slot]===fileId?null:fileId;render();}
 else if(action==='toggle-found-files'){vvShowAllFoundFiles=!vvShowAllFoundFiles;render();}
  else if(action==='play-pair')playVideoPair();
 else if(action==='edit')editFile(button.dataset.fileId);
});
document.getElementById('vvGoogleLogin').onclick=()=>vvOAuth();
document.getElementById('vvSignOut').onclick=vvSignOut;
if(window.VV_CONFIG?.supabasePublishableKey)vvInitClient();else vvSay('รอการตั้งค่า Supabase Publishable key จากผู้ดูแลระบบ');

$('topConnect').onclick=connectDrive;
$('appRefresh').onclick=async()=>{await clearSearch(false);say('กำลังตรวจสอบอัปเดตแอป…');try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)await reg.update()}catch(e){console.warn('ตรวจสอบ Service Worker update ไม่สำเร็จ',e)}if(accessToken){say('กำลังรีเฟรชรายการจาก Google Drive…');await loadFiles();if($('status').textContent.startsWith('โหลดรายการไม่สำเร็จ'))return;say('รีเฟรชข้อมูลแล้ว · ยังคงการเชื่อมต่อ Google Drive ไว้')}else{say('ตรวจสอบอัปเดตแอปแล้ว · ยังไม่มีการเชื่อมต่อ Google Drive ในหน้านี้ กรุณากด “เชื่อมต่อ Google Drive” เพื่อโหลดรายการ')} };
async function api(path,opts={}){let r=await fetch('https://www.googleapis.com/drive/v3/'+path,{...opts,headers:{Authorization:'Bearer '+accessToken,...opts.headers}});if(!r.ok)throw Error(await r.text());return r.status===204?null:r.json()}
$('clearUpload').onclick=()=>{const picker=$('files');if(picker)picker.value='';const camera=$('camera');if(camera)camera.value='front';say('ล้างไฟล์ที่เลือกแล้ว · พร้อมเลือกคลิปใหม่');};
let uploadDateChecks=[];
function localDateTimeValue(iso){const d=parseStoredDate(iso);if(!d)return '';const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())}
function renderUploadDateReview(){
 const box=$('uploadDateReview');if(!box)return;
 if(!uploadDateChecks.length){box.innerHTML='';return}
 box.innerHTML='<div class="vv-notice-title">ตรวจสอบวันที่ก่อนอัปโหลด</div>'+uploadDateChecks.map((x,i)=>'<div class="vv-upload-date-row"><b>'+esc(x.file.name)+'</b>'+(x.metadata?'<div class="muted">พบวันที่จาก metadata: '+esc(displayStoredDate(x.metadata.date))+'</div>':'<div class="muted">⚠️ ไม่พบวันที่ชัดเจน กรุณากรอกวันและเวลาก่อนอัปโหลด</div><label for="uploadDate_'+i+'">วันที่และเวลาของคลิป</label><input id="uploadDate_'+i+'" type="date" value="'+esc(x.manualValue||'')+'" required>')+'</div>').join('');
}
$('files').addEventListener('change',async()=>{
 const selected=[...$('files').files];uploadDateChecks=[];renderUploadDateReview();
 if(!selected.length)return;
 const box=$('uploadDateReview');if(box)box.textContent='กำลังตรวจสอบวันที่ภายในคลิปที่เลือก…';
 for(const file of selected){
  let metadata=null;
  try{metadata=await readMp4DateMetadata(file)}catch(error){console.warn('อ่าน metadata ไม่สำเร็จ',file.name,error)}
  uploadDateChecks.push({file,metadata,manualValue:''});
 }
 renderUploadDateReview();
 const missing=uploadDateChecks.filter(x=>!x.metadata).length;
 if(missing)say('พบ '+missing+' คลิปที่ไม่สามารถอ่านวันที่ได้ · กรุณากรอกวันที่ในช่องก่อนกดอัปโหลด');
 else say('ตรวจสอบวันที่จาก metadata ครบแล้ว · พร้อมอัปโหลด');
});
$('clearUpload').onclick=()=>{const picker=$('files');if(picker)picker.value='';const camera=$('camera');if(camera)camera.value='front';uploadDateChecks=[];renderUploadDateReview();say('ล้างไฟล์ที่เลือกแล้ว · พร้อมเลือกคลิปใหม่');};
async function uploadToDriveResumable(meta,file,mime){
 const init=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,appProperties',{
  method:'POST',
  headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(file.size)},
  body:JSON.stringify(meta)
 });
 if(!init.ok)throw Error('เริ่มส่งไฟล์ไม่สำเร็จ ('+init.status+'): '+(await init.text()).slice(0,1200));
 const sessionUrl=init.headers.get('Location');
 if(!sessionUrl)throw Error('Google Drive ไม่ส่ง URL สำหรับอัปโหลดกลับมา (ตรวจสอบสิทธิ์หรือ CORS)');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15*60*1000);
 try{
  const response=await fetch(sessionUrl,{method:'PUT',headers:{'Content-Type':mime},body:file,signal:controller.signal});
  if(!response.ok)throw Error('ส่งไฟล์ไม่สำเร็จ ('+response.status+'): '+(await response.text()).slice(0,1200));
  return await response.json();
 }catch(error){
  if(error.name==='AbortError')throw Error('หมดเวลารออัปโหลดเกิน 15 นาที');
  throw error;
 }finally{clearTimeout(timer)}
}
$('upload').onclick=async()=>{
 say('รับคำสั่งอัปโหลดแล้ว · กำลังตรวจสอบการเชื่อมต่อ…');
 if(!accessToken){say('ยังไม่มีการเชื่อมต่อ Google Drive · กรุณากดเชื่อมต่อ Google Drive ก่อน');return}
 const chosen=[...$('files').files];if(!chosen.length){say('กรุณาเลือกไฟล์ก่อนอัปโหลด');return}
 const button=$('upload');button.disabled=true;
 let succeeded=0,failed=[],skippedDuplicates=0,refreshed=false;
 try{
  say('กำลังตรวจสอบรายการใน Google Drive…');
  if(!await loadFiles())throw Error('โหลดรายการเดิมจาก Drive ไม่สำเร็จ จึงหยุดอัปโหลดเพื่อป้องกันไฟล์ซ้ำ');
  for(const x of uploadDateChecks){
   if(!x.metadata){
    const field=$('uploadDate_'+uploadDateChecks.indexOf(x));x.manualValue=field?.value||'';
    if(!x.manualValue){field?.focus();throw Error('กรุณากรอกวันที่ของคลิป '+x.file.name+' ก่อนอัปโหลด')}
    if(Number.isNaN(new Date(x.manualValue+'T12:00:00').getTime())){field?.focus();throw Error('วันที่ของคลิป '+x.file.name+' ไม่ถูกต้อง')}
   }
  }
  for(let i=0;i<chosen.length;i++){
   const file=chosen[i];
   try{
    const duplicate=filesCache.find(x=>x.name===file.name&&Number(x.size)===file.size);
    if(duplicate){skippedDuplicates++;say('ข้ามไฟล์ที่มีชื่อและขนาดตรงกับไฟล์เดิม ('+(i+1)+'/'+chosen.length+'): '+file.name);continue}
    let check=uploadDateChecks.find(x=>x.file===file);
    if(!check){const metadata=await readMp4DateMetadata(file);check={file,metadata,manualValue:''}}
    const dt=check.metadata?.date||(check.manualValue?new Date(check.manualValue+'T12:00:00').toISOString():'');
    if(!dt)throw Error('ไม่พบวันที่ต้นฉบับ กรุณาเลือกไฟล์ใหม่และกรอกวันที่');
    const origin=check.metadata?.origin||'manual';
    const mime=file.name.toLowerCase().endsWith('.ts')?'video/mp2t':(file.type||'video/mp4');
    const meta={name:file.name,mimeType:mime,appProperties:{vvApp:'VideoVault',camera:$('camera').value,sourceDate:dt,sourceDateOrigin:origin,sourceDateBasis:check.metadata?'video_metadata':'user_corrected'}};
    say('กำลังอัปโหลด '+(i+1)+'/'+chosen.length+': '+file.name+' · '+(file.size/1024/1024).toFixed(1)+' MB');
    const uploaded=await uploadToDriveResumable(meta,file,mime);
    filesCache.push({id:uploaded.id,name:uploaded.name,size:String(file.size),mimeType:uploaded.mimeType,appProperties:uploaded.appProperties||meta.appProperties});
    succeeded++;render();
    say('อัปโหลดสำเร็จ '+succeeded+'/'+chosen.length+' ไฟล์ · '+file.name);
   }catch(error){failed.push(file.name+': '+error.message);console.error('Upload failed',file.name,error)}
  }
 }catch(error){failed.push(error.message);console.error('Upload process failed',error)}
 finally{button.disabled=false;$('files').value='';uploadDateChecks=[];renderUploadDateReview()}
 if(accessToken)refreshed=await loadFiles();
 let summary=failed.length===0&&succeeded>0?'อัปโหลดสำเร็จ '+succeeded+' ไฟล์':succeeded===0&&failed.length?'อัปโหลดไม่สำเร็จ '+failed.length+' รายการ':succeeded>0?'อัปโหลดเสร็จบางส่วน · สำเร็จ '+succeeded+' ไฟล์ · ไม่สำเร็จ '+failed.length+' รายการ':'ไม่มีไฟล์ใหม่ที่อัปโหลด';
 if(skippedDuplicates)summary+=' · ข้ามไฟล์ซ้ำ '+skippedDuplicates+' ไฟล์';
 if(failed.length)summary+='\nรายละเอียด: '+failed.join('\n');
 if(!refreshed)summary+='\nโหลดรายการจาก Drive หลังอัปโหลดไม่สำเร็จ';
 say(summary);
 alert(summary);
};
async function loadFiles(renderAfter=true){if(!accessToken)return false;try{let q=encodeURIComponent("trashed=false and (mimeType contains 'video/' or name contains '.ts' or name contains '.TS')");let all=[],pageToken='';do{let page=await api('files?q='+q+'&pageSize=1000&orderBy=name&fields=nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,webViewLink,appProperties)'+(pageToken?'&pageToken='+encodeURIComponent(pageToken):''));all.push(...(page.files||[]));pageToken=page.nextPageToken||''}while(pageToken);filesCache=all;if(renderAfter)render();return true}catch(e){say('โหลดรายการไม่สำเร็จ: '+e.message);return false}}
let vvPickedVideos={1:null,2:null};
let vvSearchCleared=true;
let vvShowAllFoundFiles=false;
let vvVisibleFiles=[];
let vvMoreButton='';
function selectedCameraTypes(){return ['front','rear','unknown'].filter(type=>$('filter'+type[0].toUpperCase()+type.slice(1)).checked)}
function render(){
 if(vvSearchCleared){$('list').innerHTML='<div class="muted">ล้างผลการค้นหาแล้ว · กดค้นหาเพื่อแสดงวิดีโอ</div>';if($('searchNotifications'))$('searchNotifications').innerHTML='<div class="muted">🔔 ยังไม่มีผลการค้นหา</div>';return}
 const date=parseSearchDate($('searchDate').value),cams=selectedCameraTypes();
 const arr=filesCache.filter(f=>{
  const p=f.appProperties||{},raw=String(p.sourceDate||''),hasSourceDate=!!parseStoredDate(raw);
  const localDate=hasSourceDate?dateToLocalInput(parseStoredDate(raw)):'';
  const dateMatch=!date||(hasSourceDate&&localDate.slice(0,10)===date);
  return date!==null&&dateMatch&&cams.includes(p.camera||'unknown');
 });
 arr.sort((a,b)=>String(b.appProperties?.sourceDate||'').localeCompare(String(a.appProperties?.sourceDate||''))||String(a.name||'').localeCompare(String(b.name||'')));
 vvVisibleFiles=vvShowAllFoundFiles?arr:arr.slice(0,3);
 visibleFiles=vvVisibleFiles;
 vvMoreButton=arr.length>3?'<div class="vv-pair-footer"><button class="secondary" data-vv-action="toggle-found-files">'+(vvShowAllFoundFiles?'ย่อรายการ':'ดูไฟล์ทั้งหมด ('+arr.length+' ไฟล์)')+'</button></div>':'';
 moreButton=vvMoreButton;
 const notice=$('searchNotifications');
 if(notice){
  if(!arr.length){vvPickedVideos={1:null,2:null};notice.innerHTML='<div class="muted">🔔 ไม่พบวิดีโอที่ตรงกับเงื่อนไขการค้นหา</div>';}
  else if(arr.length<=2){notice.innerHTML='<div class="vv-notice-title">🔔 พบวิดีโอ '+arr.length+' ไฟล์ · '+(arr.length===1?'เปิดในจอเดียวอัตโนมัติ':'เปิดแสดง 2 จออัตโนมัติ')+'</div>'+arr.map((f,i)=>'<div class="vv-notice-item"><span>'+esc(f.name)+'</span><button data-vv-action="play" data-file-id="'+esc(f.id)+'" data-screen="'+(i+1)+'">เปิดจอ '+(i+1)+'</button></div>').join('');}
  else {notice.innerHTML='<div class="vv-notice-title">🔔 พบวิดีโอ '+arr.length+' ไฟล์ · เลือก 2 คลิปเพื่อดูพร้อมกัน</div>'+vvVisibleFiles.map(f=>'<div class="vv-pick-item"><span>'+esc(f.name)+'</span><div class="vv-pick-actions"><button class="secondary" data-vv-action="pick-screen" data-file-id="'+esc(f.id)+'" data-screen="1">'+(vvPickedVideos[1]===f.id?'✓ เลือกจอ 1':'เลือกจอ 1')+'</button><button class="secondary" data-vv-action="pick-screen" data-file-id="'+esc(f.id)+'" data-screen="2">'+(vvPickedVideos[2]===f.id?'✓ เลือกจอ 2':'เลือกจอ 2')+'</button></div></div>').join('')+'<div class="vv-pair-footer"><div class="muted">จอ 1: '+esc(arr.find(f=>f.id===vvPickedVideos[1])?.name||'ยังไม่ได้เลือก')+'<br>จอ 2: '+esc(arr.find(f=>f.id===vvPickedVideos[2])?.name||'ยังไม่ได้เลือก')+'</div><button data-vv-action="play-pair" '+(!vvPickedVideos[1]||!vvPickedVideos[2]||vvPickedVideos[1]===vvPickedVideos[2]?'disabled':'')+'>เล่น 2 จอพร้อมกัน</button></div>'+vvMoreButton;}
 }
 if(!arr.length){$('list').innerHTML='ไม่พบวิดีโอที่ตรงกับเงื่อนไข';return}
 const selectedEntries=[1,2].map(slot=>({slot,file:arr.find(f=>f.id===vvPickedVideos[slot])})).filter(entry=>entry.file);
 if(!selectedEntries.length){$('list').innerHTML='<div class="muted">พบ '+arr.length+' ไฟล์ · ยังไม่มีคลิปที่เลือกจอ 1 หรือจอ 2</div>';return}
 const cameraNames={front:'กล้องหน้า',rear:'กล้องหลัง',unknown:'ไม่ระบุ'};
 const dates=new Map();
 for(const entry of selectedEntries){
  const f=entry.file,p=f.appProperties||{},parsed=parseStoredDate(p.sourceDate),key=parsed?dateToLocalInput(parsed).slice(0,10):'ไม่ทราบวันที่';
  if(!dates.has(key))dates.set(key,new Map());
  const camera=p.camera||'unknown',groups=dates.get(key);
  if(!groups.has(camera))groups.set(camera,[]);
  groups.get(camera).push(entry);
 }
 const fileHtml=entry=>{
  const f=entry.file,p=f.appProperties||{},slot=entry.slot;
  return '<div class="item"><b>ไฟล์ที่ '+slot+' · จอ '+slot+'</b><div>'+esc(f.name)+'</div><div class="muted">วันเวลาวิดีโอ: '+esc(displayStoredDate(p.sourceDate))+' · '+esc(sourceDateLabel(p.sourceDateOrigin))+'</div><div class="muted">กล้อง: '+esc(cameraNames[p.camera]||cameraNames.unknown)+' · '+esc(f.mimeType)+'</div><div class="row"><button data-vv-action="play" data-file-id="'+esc(f.id)+'" data-screen="'+slot+'">เล่นไฟล์ที่ '+slot+' ในจอ '+slot+'</button><button class="secondary" data-vv-action="edit" data-file-id="'+esc(f.id)+'">แก้ไขข้อมูล</button><a target="_blank" rel="noopener" href="https://drive.google.com/uc?id='+encodeURIComponent(f.id)+'&export=download">ดาวน์โหลด</a></div></div>';
 };
 const ordered=[...dates.entries()].sort((a,b)=>a[0]==='ไม่ทราบวันที่'?1:b[0]==='ไม่ทราบวันที่'?-1:b[0].localeCompare(a[0]));
 $('list').innerHTML='<div class="muted">แสดงเฉพาะไฟล์ที่เลือกขึ้นจอ ('+selectedEntries.length+' จาก '+arr.length+' ผลการค้นหา)</div>'+ordered.map(([day,groups])=>'<section class="vv-date-group"><h3>'+esc(day)+'</h3>'+[...groups.entries()].map(([camera,items])=>'<div class="vv-camera-group"><h4>'+esc(cameraNames[camera]||cameraNames.unknown)+' · '+items.length+' ไฟล์</h4>'+items.map(fileHtml).join('')+'</div>').join('')+'</section>').join('');
}
const vvVideoUrls={v1:null,v2:null};
const vvMpegPlayers={v1:null,v2:null};
function videoMimeFor(file,blob){
 const declared=String(file?.mimeType||blob?.type||'').toLowerCase();
 if(declared.startsWith('video/'))return declared;
 const name=String(file?.name||'').toLowerCase();
 if(name.endsWith('.mp4'))return 'video/mp4';
 if(name.endsWith('.mov'))return 'video/quicktime';
 if(name.endsWith('.ts'))return 'video/mp2t';
 return 'video/mp4';
}
function waitVideoReady(v,player){
 if(v.readyState>=1)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  let done=false;
  const finish=err=>{if(done)return;done=true;clearTimeout(timer);v.removeEventListener('loadedmetadata',loaded);v.removeEventListener('error',failed);if(player&&window.mpegts)player.off(mpegts.Events.ERROR,playerError);err?reject(err):resolve()};
  const loaded=()=>finish();
  const failed=()=>{const e=v.error;finish(Error('เบราว์เซอร์ถอดรหัสวิดีโอไม่ได้ (MediaError '+(e?.code||'ไม่ทราบ')+') · codec อาจไม่รองรับ'))};
  const playerError=(type,detail,info)=>finish(Error('ตัวเล่น MPEG-TS แจ้งข้อผิดพลาด: '+[type,detail,info?.code].filter(Boolean).join(' / ')));
  const timer=setTimeout(()=>finish(Error('รอข้อมูลวิดีโอนานเกินไป · ไฟล์อาจเสียหรือ codec ไม่รองรับ')),30000);
  v.addEventListener('loadedmetadata',loaded,{once:true});
  v.addEventListener('error',failed,{once:true});
  if(player&&window.mpegts)player.on(mpegts.Events.ERROR,playerError);
 });
}
function clearVideoPlayer(videoId){
 const v=$(videoId),player=vvMpegPlayers[videoId];
 if(player){try{player.pause();player.unload();player.detachMediaElement();player.destroy()}catch(e){console.warn('destroy MPEG-TS player',e)}vvMpegPlayers[videoId]=null}
 if(v){v.pause();v.removeAttribute('src');v.load()}
 if(vvVideoUrls[videoId]){URL.revokeObjectURL(vvVideoUrls[videoId]);vvVideoUrls[videoId]=null}
}
async function loadVideoIntoPlayer(id,n){
 const videoId=n===2?'v2':'v1',v=$(videoId);
 const file=filesCache.find(x=>x.id===id)||{id,name:'',mimeType:''};
 const r=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+'?alt=media',{headers:{Authorization:'Bearer '+accessToken}});
 if(!r.ok){let detail='';try{detail=await r.text()}catch(_){};throw Error('อ่านไฟล์จาก Google Drive ไม่สำเร็จ ('+r.status+'): '+detail.slice(0,500))}
 const raw=await r.blob();
 if(!raw.size)throw Error('ไฟล์วิดีโอว่างเปล่า');
 clearVideoPlayer(videoId);
 v.setAttribute('playsinline','');v.setAttribute('controls','');v.preload='metadata';v.dataset.file=id;
 const url=URL.createObjectURL(raw);
 vvVideoUrls[videoId]=url;
 const isTs=String(file.name||'').toLowerCase().endsWith('.ts')||String(file.mimeType||'').toLowerCase()==='video/mp2t';
 if(isTs){
  if(!window.mpegts||!mpegts.isSupported())throw Error('เบราว์เซอร์นี้ไม่รองรับ Media Source Extensions ที่จำเป็นสำหรับเล่นไฟล์ TS');
  const player=mpegts.createPlayer({type:'mpegts',url,isLive:false},{enableWorker:false,lazyLoad:false,stashInitialSize:128*1024});
  vvMpegPlayers[videoId]=player;
  player.attachMediaElement(v);
  player.load();
  await waitVideoReady(v,player);
 }else{
  const mime=videoMimeFor(file,raw);
  const blob=raw.type===mime?raw:new Blob([raw],{type:mime});
  if(blob!==raw){URL.revokeObjectURL(url);const fixedUrl=URL.createObjectURL(blob);vvVideoUrls[videoId]=fixedUrl;v.src=fixedUrl}else v.src=url;
  v.load();
  await waitVideoReady(v,null);
 }
 return v;
}
async function tryPlayVideo(v){
 try{await v.play();return true}catch(e){console.warn('เบราว์เซอร์บล็อก autoplay หรือเริ่มเล่นไม่ได้',e);return false}
}
async function playVideoPair(){
 if(!accessToken){say('กรุณาเชื่อมต่อ Google Drive ก่อน');return}
 if(!vvPickedVideos[1]||!vvPickedVideos[2]||vvPickedVideos[1]===vvPickedVideos[2])return;
 say('กำลังโหลดวิดีโอ 2 ไฟล์จาก Google Drive…');
 try{
  $('pane2').style.display='block';
  const [v1,v2]=await Promise.all([loadVideoIntoPlayer(vvPickedVideos[1],1),loadVideoIntoPlayer(vvPickedVideos[2],2)]);
  document.querySelector('.videos')?.scrollIntoView({behavior:'smooth',block:'start'});
  const results=await Promise.all([tryPlayVideo(v1),tryPlayVideo(v2)]);
  say(results.every(Boolean)?'กำลังเล่นวิดีโอ 2 จอพร้อมกัน':'โหลดวิดีโอทั้ง 2 จอแล้ว · หากยังไม่เล่น ให้แตะ ▶ บนแต่ละจอ');
 }catch(e){console.error('โหลดวิดีโอคู่ไม่สำเร็จ',e);say('เปิดวิดีโอ 2 จอไม่สำเร็จ: '+e.message)}
}
window.playFile=async(id,n=1)=>{
 const videoId=n===2?'v2':'v1',v=$(videoId),panel=v?.closest('.panel');
 if(!accessToken){say('ยังไม่ได้เชื่อมต่อ Google Drive · กรุณาเชื่อมต่อใหม่ก่อนดูวิดีโอ');return}
 if(!v){say('ไม่พบพื้นที่เล่นวิดีโอ');return}
 if(n===1)$('pane2').style.display='none';
 say('กำลังโหลดวิดีโอจาก Google Drive…');
 try{
  await loadVideoIntoPlayer(id,n);
  if(panel)panel.scrollIntoView({behavior:'smooth',block:'start'});
  const started=await tryPlayVideo(v);
  say(started?'กำลังเล่นวิดีโอในหัวข้อดูวิดีโอ':'โหลดวิดีโอพร้อมแล้ว · แตะ ▶ บนเครื่องเล่นเพื่อเริ่มดู');
 }catch(e){console.error('เปิดวิดีโอไม่สำเร็จ',id,e);say('เปิดวิดีโอไม่สำเร็จ: '+e.message)}
};
window.editFile=async id=>{let f=filesCache.find(x=>x.id===id),p=f?.appProperties||{};let d=parseStoredDate(p.sourceDate);let dt=prompt('แก้ไขวันเวลา (YYYY-MM-DDTHH:mm) หรือเว้นว่างหากยังไม่ทราบ',d?dateToLocalInput(d):'');if(dt===null)return;let cam=prompt('ประเภทกล้อง: front / rear / unknown',p.camera||'unknown');if(cam===null)return;try{let valid=dt.trim()===''?'':dt.trim();if(valid&&!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2})?$/.test(valid))throw Error('รูปแบบวันเวลาไม่ถูกต้อง');await fetch('https://www.googleapis.com/drive/v3/files/'+id+'?fields=id',{method:'PATCH',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({appProperties:{...p,sourceDate:valid,camera:cam,sourceDateOrigin:valid?'manual':'unknown',sourceDateBasis:valid?'user_corrected':'not_found'}})}).then(async r=>{if(!r.ok)throw Error(await r.text())});say('แก้ไขข้อมูลแล้ว');await loadFiles()}catch(e){say('แก้ไขไม่สำเร็จ: '+e.message)}};
async function clearSearch(refreshDrive=true){vvSearchCleared=true;vvShowAllFoundFiles=false;vvPickedVideos={1:null,2:null};clearVideoPlayer('v1');clearVideoPlayer('v2');$('pane2').style.display='none';$('searchDate').value='';$('filterFront').checked=true;$('filterRear').checked=true;$('filterUnknown').checked=false;$('searchNotifications').innerHTML='<div class="muted">🔔 ล้างการแจ้งเตือนการค้นหาเดิมแล้ว</div>';$('list').innerHTML='<div class="muted">ล้างผลการค้นหาแล้ว · กำลังเตรียมรายการวิดีโอใหม่</div>';if(refreshDrive&&accessToken){say('ล้างประวัติการค้นหาแล้ว · กำลังรีเฟรชรายการจาก Google Drive…');const ok=await loadFiles(false);if(ok){$('list').innerHTML='<div class="muted">ล้างผลการค้นหาแล้ว · โหลดรายการล่าสุดเรียบร้อย · กดค้นหาเพื่อแสดงวิดีโอ</div>';if($('searchNotifications'))$('searchNotifications').innerHTML='<div class="muted">🔔 ยังไม่มีผลการค้นหา</div>';say('ล้างประวัติการค้นหาแล้ว · รีเฟรชข้อมูลจาก Google Drive เรียบร้อย');}else say('ล้างประวัติการค้นหาแล้ว แต่รีเฟรชรายการไม่สำเร็จ · '+$('status').textContent)}else if(refreshDrive){$('list').innerHTML='<div class="muted">ล้างผลการค้นหาแล้ว · เชื่อมต่อ Google Drive เพื่อรีเฟรชรายการ</div>';say('ล้างประวัติการค้นหาแล้ว · กรุณาเชื่อมต่อ Google Drive เพื่อโหลดรายการล่าสุด')}else{say('ล้างประวัติการค้นหาแล้ว · กำลังตรวจสอบอัปเดตแอป…')}}
async function backfillVideoDates(){
 if(!accessToken)return {updated:0,notFound:0,failed:0,skipped:0};
 const candidates=filesCache.filter(f=>/\.(mp4|mov)$/i.test(f.name||'')&&!parseStoredDate(f.appProperties?.sourceDate)&&f.appProperties?.sourceDateBasis!=='video_metadata');
 let updated=0,notFound=0,failed=0,skipped=0;
 for(let i=0;i<candidates.length;i++){
  const f=candidates[i];
  try{
   say('กำลังตรวจสอบวันที่คลิปเก่า '+(i+1)+'/'+candidates.length+': '+f.name);
   const response=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(f.id)+'?alt=media',{headers:{Authorization:'Bearer '+accessToken}});
   if(!response.ok)throw Error('อ่านไฟล์จาก Drive ไม่สำเร็จ ('+response.status+')');
   const blob=await response.blob();
   const file=new File([blob],f.name,{type:blob.type||f.mimeType||'video/mp4'});
   const metadata=await readMp4DateMetadata(file);
   if(!metadata){notFound++;continue}
   const props={...(f.appProperties||{}),sourceDate:metadata.date,sourceDateOrigin:metadata.origin,sourceDateBasis:'video_metadata'};
   const patch=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(f.id)+'?fields=id,appProperties',{method:'PATCH',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({appProperties:props})});
   if(!patch.ok)throw Error('บันทึกวันที่กลับ Drive ไม่สำเร็จ ('+patch.status+')');
   f.appProperties=props;updated++;
  }catch(error){failed++;console.error('ตรวจสอบวันที่คลิปเก่าไม่สำเร็จ',f.name,error)}
 }
 return {updated,notFound,failed,skipped,candidates:candidates.length};
}
$('clearSearch').onclick=()=>clearSearch(true);$('refresh').onclick=async()=>{const searchDate=parseSearchDate($('searchDate').value);if(searchDate===null){say('รูปแบบวันที่ไม่ถูกต้อง · กรุณากรอก DD/MM/YYYY เช่น 09/12/2026');$('searchDate').focus();return}if(!accessToken){say('กรุณาเชื่อมต่อ Google Drive ก่อนค้นหา');return}vvSearchCleared=false;vvShowAllFoundFiles=false;say('กำลังค้นหาวิดีโอทั้งหมดจาก Google Drive…');const ok=await loadFiles();if(!ok)return;const result=await backfillVideoDates();render();const matches=filesCache.filter(f=>{const p=f.appProperties||{},d=parseStoredDate(p.sourceDate),day=d?dateToLocalInput(d).slice(0,10):'';return (!searchDate||day===searchDate)&&selectedCameraTypes().includes(p.camera||'unknown')}).sort((a,b)=>String(b.appProperties?.sourceDate||'').localeCompare(String(a.appProperties?.sourceDate||'')));say('ค้นหาเสร็จแล้ว · พบ '+matches.length+' ไฟล์ที่ตรงเงื่อนไข · ตรวจสอบวันที่คลิปเก่าเพิ่ม '+result.updated+' ไฟล์ · ไม่พบ metadata '+result.notFound+' ไฟล์ · ผิดพลาด '+result.failed+' ไฟล์');if(matches.length===1){vvPickedVideos={1:matches[0].id,2:null};render();try{await playFile(matches[0].id,1)}catch(e){}}else if(matches.length===2){vvPickedVideos={1:matches[0].id,2:matches[1].id};render();await playVideoPair()}};$('searchDate').onchange=()=>{vvShowAllFoundFiles=false;const d=parseSearchDate($('searchDate').value);if(d===null){say('กรุณากรอกวันที่เป็น DD/MM/YYYY เช่น 09/12/2026');return}vvPickedVideos={1:null,2:null};render()};$('openSearchCalendar').onclick=()=>{const picker=$('searchDatePicker');const parsed=parseSearchDate($('searchDate').value);picker.value=parsed||'';try{if(typeof picker.showPicker==='function')picker.showPicker();else picker.click()}catch(error){picker.click()}};$('searchDatePicker').onchange=()=>{const value=$('searchDatePicker').value;if(!value)return;const [year,month,day]=value.split('-');$('searchDate').value=day+'/'+month+'/'+year;$('searchDate').dispatchEvent(new Event('change',{bubbles:true}))};['filterFront','filterRear','filterUnknown'].forEach(id=>$(id).onchange=()=>{vvShowAllFoundFiles=false;vvPickedVideos={1:null,2:null};render()});
$('single').onclick=()=>{$('pane2').style.display='none'};$('dual').onclick=()=>{$('pane2').style.display='block'};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
initGoogle();

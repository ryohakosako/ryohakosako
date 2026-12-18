import './shot-policy.js'
import {get} from 'node:https'
import {lookup} from 'node:dns/promises'
import {createRequire} from 'node:module'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const require=createRequire(import.meta.url)
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export function publicAddress(ip){
 const [a,b,c]=ip.split('.').map(Number)
 return !(
  a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
  a===100&&b>=64&&b<=127||a===192&&(b===168||b===0||b===88&&c===99)||
  a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113||
  ip==='168.63.129.16'
 )
}
function playwright(){
 try{return require('playwright')}
 catch{return require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
}
// Fetch resources with a pinned public IPv4. Never forward cookies or credentials.
function resource(u,address,hops=0){
 return new Promise((resolve,reject)=>{
  const large=u.hostname==='ryohakosako.github.io'&&/\.(wasm|pck)$/.test(u.pathname)
  const r=get(u,{agent:false,family:4,lookup:(_,opts,cb)=>cb(null,address,4),
   headers:{'User-Agent':'ryohakosako-portal-preview/1.0','Accept-Encoding':'identity'},
   signal:AbortSignal.timeout(large?60000:14000)},res=>{
   const status=res.statusCode
   if(status>=300&&status<400){
    res.resume()
    try{
     const next=new URL(res.headers.location,u)
     if(hops>=3||next.origin!==u.origin||next.username||next.password)throw Error('redirect')
     resolve(resource(next,address,hops+1))
    }catch(e){reject(e)}
    return
   }
   const chunks=[]
   let size=0
   res.on('error',reject)
   res.on('data',b=>{
    size+=b.length
    if(size>(large?64000000:8000000))res.destroy(Error('resource too large'))
    else chunks.push(b)
   })
   res.on('end',()=>resolve({status,contentType:res.headers['content-type']||'application/octet-stream',body:Buffer.concat(chunks)}))
  })
  r.on('error',reject)
 })
}
export async function capture(link,approved){
 if(!portalShots.allowed(link,approved))throw Error('撮影対象外')
 const target=new URL(link)
 const {address}=await lookup(target.hostname,{family:4})
 if(!publicAddress(address))throw Error('公開サイト以外は撮影できません')
 // Pin DNS for the full lifetime of this browser and block other origins.
 const browser=await playwright().chromium.launch({
  ...(process.platform==='win32'?{channel:'msedge'}:{}),
  args:['--no-proxy-server','--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
   '--host-resolver-rules=MAP * ~NOTFOUND']
 })
 try{
  const ctx=await browser.newContext({viewport:{width:800,height:800},locale:'ja-JP',timezoneId:'Asia/Tokyo',
   serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',colorScheme:'light'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async route=>{
   const req=route.request(), u=new URL(req.url())
   if(u.origin!==target.origin||u.username||u.password||req.method()!=='GET'||['media','eventsource'].includes(req.resourceType()))return route.abort()
   try{await route.fulfill(await resource(u,address))}
   catch{await route.abort().catch(()=>{})}
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  const res=await page.goto(link,{waitUntil:'domcontentloaded',timeout:22000})
  if(!res?.ok()||new URL(page.url()).origin!==target.origin)throw Error('リンク先を開けません')
  await page.waitForLoadState('networkidle',{timeout:4000}).catch(()=>{})
  if(await page.locator('link[id="-gd-engine-icon"]').count()){
   await page.locator('#status').waitFor({state:'detached',timeout:65000})
  }
  await page.waitForTimeout(900)
  if(new URL(page.url()).origin!==target.origin||/^(access denied|just a moment|403|404|page not found)/i.test(await page.title())||
     !await page.evaluate(()=>document.body.innerText.trim()||document.querySelector('img,canvas,svg')))throw Error('ページを確認できません')
  const png=await page.screenshot({animations:'disabled',timeout:8000})
  // Encode on a clean origin, isolated from the captured page.
  const blank=await browser.newPage()
  const encoded=await blank.evaluate(async raw=>{
   const img=new Image()
   img.src='data:image/png;base64,'+raw
   await img.decode()
   const c=document.createElement('canvas')
   c.width=c.height=512
   c.getContext('2d').drawImage(img,0,0,512,512)
   return c.toDataURL('image/webp',.78).split(',')[1]
  },png.toString('base64'))
  const bytes=Buffer.from(encoded,'base64')
  if(bytes.toString('ascii',8,12)!=='WEBP'||bytes.length>300000)throw Error('変換失敗')
  return bytes
 }finally{await browser.close()}
}

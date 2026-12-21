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
function resource(u,address,hops=0,permit=()=>true){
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
     if(hops>=3||next.origin!==u.origin||next.username||next.password||!permit(next))throw Error('redirect')
     resolve(resource(next,address,hops+1,permit))
    }catch(e){reject(e)}
    return
   }
   const chunks=[]
   let size=0
   res.on('error',reject)
   res.on('data',b=>{
    size+=b.length
    if(size>(large?64000000:u.hostname==='web-cdn.bsky.app'?20000000:8000000))res.destroy(Error('resource too large'))
    else chunks.push(b)
   })
   const headers={}
   for(const key of ['access-control-allow-origin','access-control-allow-credentials','cross-origin-resource-policy','content-encoding']){
    if(res.headers[key])headers[key]=res.headers[key]
   }
   res.on('end',()=>resolve({status,headers,contentType:res.headers['content-type']||'application/octet-stream',body:Buffer.concat(chunks)}))
  })
  r.on('error',reject)
 })
}
// Apply the most specific matching public crawler rule before accessing a page.
export function robotAllows(text,path){
 const groups=[]
 let group
 for(const line of text.split(/\r?\n/)){
  const match=line.split('#')[0].match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i)
  if(!match)continue
  const [,key,value]=match
  if(key.toLowerCase()==='user-agent'){
   if(!group||group.rules.length){group={agents:[],rules:[]};groups.push(group)}
   group.agents.push(value.toLowerCase())
  }else if(group)group.rules.push({allow:key.toLowerCase()==='allow',value})
 }
 const specific=groups.filter(g=>g.agents.includes('ryohakosako-portal-preview'))
 const applicable=specific.length?specific:groups.filter(g=>g.agents.includes('*'))
 let longest=-1,ok=true
 for(const {allow,value} of applicable.flatMap(g=>g.rules)){
  if(!value||value.length<longest)continue
  const end=value.endsWith('$')
  const parts=(end?value.slice(0,-1):value).split('*')
  let rest=path
  if(!rest.startsWith(parts[0]))continue
  rest=rest.slice(parts[0].length)
  if(end&&parts.length>1){
   const last=parts.pop()
   if(!rest.endsWith(last))continue
   rest=rest.slice(0,rest.length-last.length)
  }else if(end&&rest)continue
  if(!parts.slice(1).every(s=>{
   const i=rest.indexOf(s)
   if(i<0)return false
   rest=rest.slice(i+s.length)
   return true
  }))continue
  ok=value.length===longest?ok||allow:allow
  longest=value.length
 }
 return ok
}
const assets={
 'bsky.app':['web-cdn.bsky.app','public.api.bsky.app','cdn.bsky.app','api.bsky.app','bsky.social'],
 'www.deviantart.com':['static.parastorage.com','a.deviantart.net','st.deviantart.net','images-wixmp-ed30a86b8c4ca887773594c2.wixmp.com'],
 'misskey.io':['proxy.misskeyusercontent.jp','media.misskeyusercontent.jp'],
 'note.com':['assets.st-note.com','d2l930y2yx77uc.cloudfront.net']
}
async function resolvePublic(hostname){
 const {address}=await lookup(hostname,{family:4})
 if(!publicAddress(address))throw Error('公開サイト以外は撮影できません')
 return address
}
export async function capture(link,seconds){
 const waitMs=Math.round(portalShots.delay(seconds)*1000)
 const controller=new AbortController()
 let timer
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{
   controller.abort()
   reject(Error('撮影がタイムアウトしました'))
  },150000+waitMs)
 })
 try{return await Promise.race([capturePage(link,waitMs,controller.signal),deadline])}
 finally{clearTimeout(timer)}
}
async function capturePage(link,waitMs,signal){
 if(!portalShots.allowed(link))throw Error('撮影対象外')
 const target=new URL(link)
 const address=await resolvePublic(target.hostname)
 const addresses=new Map([[target.hostname,address]])
 const rules=await resource(new URL('/robots.txt',target),address)
 if(rules.status!==404&&rules.status!==410&&rules.status!==200)throw Error('robots.txt 確認失敗')
 const robots=rules.status===200?rules.body.toString():''
 const permitted=u=>robotAllows(robots,u.pathname+u.search)
 if(!permitted(target))throw Error('自動取得対象外')
 // Pin DNS for the full lifetime of this browser and block other origins.
 signal.throwIfAborted()
 const browser=await playwright().chromium.launch({
  ...(process.platform==='win32'?{channel:'msedge'}:{}),
  args:['--no-proxy-server','--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
   '--host-resolver-rules=MAP * ~NOTFOUND']
 })
 const stop=()=>browser.close().catch(()=>{})
 signal.addEventListener('abort',stop,{once:true})
 try{
  signal.throwIfAborted()
  const ctx=await browser.newContext({viewport:{width:800,height:800},locale:'ja-JP',timezoneId:'Asia/Tokyo',
   serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',colorScheme:'light'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async route=>{
   const req=route.request(), u=new URL(req.url())
   const same=u.origin===target.origin
   const asset=assets[target.hostname]?.includes(u.hostname)&&u.protocol==='https:'&&!u.port&&req.resourceType()!=='document'
   if((same?!permitted(u):!asset)||u.username||u.password||req.method()!=='GET'||['media','eventsource'].includes(req.resourceType()))return route.abort()
   try{
    if(!addresses.has(u.hostname))addresses.set(u.hostname,resolvePublic(u.hostname))
    const response=await resource(u,await addresses.get(u.hostname),0,same?permitted:undefined)
    await route.fulfill(response)
   }
   catch{await route.abort().catch(()=>{})}
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  const res=await page.goto(link,{waitUntil:'load',timeout:30000})
  if(!res?.ok()||new URL(page.url()).origin!==target.origin)throw Error('リンク先を開けません')
  await page.waitForLoadState('networkidle',{timeout:4000}).catch(()=>{})
  if(await page.locator('link[id="-gd-engine-icon"]').count()){
   await page.locator('#status').waitFor({state:'detached',timeout:65000})
  }
  if(target.hostname==='bsky.app'&&target.pathname.startsWith('/profile/')){
   await page.waitForFunction(()=>document.body.innerText.includes('@')&&document.body.innerText.length>30,null,{timeout:20000})
  }
  if(waitMs)await page.waitForTimeout(waitMs)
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
 }finally{signal.removeEventListener('abort',stop);await browser.close()}
}

import fs from 'node:fs/promises'
import {capture,digest} from './capture.mjs'
import {pathToFileURL} from 'node:url'
const {base,automatic,matches,interval,next}=portalShots
// This first-run WebP contains only the Godot startup logo, not the app.
const splashHash='a4a32a95180b5ae9b889de3a22f45bf2e1fc1599fb4e8cfb7b8011d623f30df2'
const validHash=h=>/^[a-f0-9]{64}$/.test(h)
async function prior(path){
 const r=await fetch(base+path+'?v='+Date.now(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})
 if(path==='shots.json'&&r.status===404)return Buffer.from('[]')
 if(!r.ok)throw Error('Previous Pages data unavailable: '+r.status)
 return Buffer.from(await r.arrayBuffer())
}
export async function refresh(posts,old,{daily=false,now=new Date(),shoot=capture,download=prior,root='_site'}={}){
 const previous=new Map(old.map(row=>[row.id,row]))
 const plan=[]
 for(const p of posts){
  const url=p.links[0]
  if(p.status!=='public'||!automatic(p))continue
  const days=interval(p.shotDays)
  const last=previous.get(p.id)
  const seed=p.shot
  const usePrevious=matches(p,last)&&validHash(last.hash)&&(!seed||Date.parse(last.at)>=Date.parse(seed.at))
  const current=usePrevious?last:seed
  const due=!current||!!(days&&(current.hash===splashHash||daily&&next(current.at,days)<=now))
  plan.push({p,url,current,usePrevious,due})
 }
 if(daily&&!plan.some(t=>t.due))return false
 const records=[],seen=new Map()
 const dir=root+'/shots'
 await fs.mkdir(dir,{recursive:true})
 let successes=0
 for(const {p,url,current,usePrevious,due} of plan){
  let bytes,at=current?.at
  if(due){
   const delay=portalShots.delay(p.shotDelay)
   const key=JSON.stringify([url,delay])
   if(!seen.has(key)){
    try{
     const frame=await shoot(url,delay)
     if(digest(frame)===splashHash)throw Error('Splash screen')
     seen.set(key,frame)
    }
    catch{console.warn('Capture failed for post',p.id);seen.set(key,null)}
   }
   bytes=seen.get(key)
   if(bytes){at=now.toISOString();successes++}
  }
  if(!bytes&&current){
   if(!validHash(current.hash))throw Error('Invalid image hash')
   bytes=usePrevious?await download('shots/'+current.hash+'.webp'):await fs.readFile('images/'+current.id+'-s.webp')
   if(digest(bytes)!==current.hash)throw Error('Cannot restore previous thumbnail')
  }
  if(!bytes)continue
  const hash=digest(bytes)
  await fs.writeFile(dir+'/'+hash+'.webp',bytes)
  records.push({id:p.id,url,at,hash,shotKey:p.shotKey})
 }
 await fs.writeFile(root+'/shots.json',JSON.stringify(records))
 console.log('Captured',successes,'of',plan.filter(t=>t.due).length,'due;',records.length,'available')
 return !daily||successes>0
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const daily=process.env.GITHUB_EVENT_NAME==='schedule'
 const {posts}=JSON.parse(await fs.readFile('_site/posts.json'))
 const old=await prior('shots.json')
 const deploy=await refresh(posts,JSON.parse(old),{daily})
 if(process.env.GITHUB_OUTPUT)await fs.appendFile(process.env.GITHUB_OUTPUT,'deploy='+deploy+'\n')
}

const $=s=>document.querySelector(s), main=$('main'),q=$('#q')
const admin=location.pathname.endsWith('/admin')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const url=s=>/^https?:\/\/\S+$/i.test(s)?esc(s):''
const date=s=>new Date(s).toLocaleDateString('sv-SE').replaceAll('-','.')
const title=p=>p.title||plainBody(p).slice(0,42)||p.links[0]||'画像'
const pic=(v,small=false)=>typeof v==='string'?(admin?'private/':'images/')+v+(small?'-s':'')+'.webp':v[small?'small':'full']
let data,tag='',previousTag='',list=false,status=''
function theme(t){
 document.documentElement.dataset.theme=t
 $('#theme').textContent=t==='dark'?'☀':'☾'
 localStorage.theme=t
}
theme(localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))
$('#theme').onclick=()=>theme(localStorage.theme==='dark'?'light':'dark')
// Reject raw HTML and restrict links to web URLs and portal routes.
const md=markdownit({html:false,breaks:true,linkify:true})
md.linkify.set({fuzzyLink:false,fuzzyEmail:false})
const routePattern=/^(?:#|\?post=)([\w-]+)$/
md.validateLink=s=>!!url(s)||routePattern.test(s)||/^attachment:\d+$/.test(s)
md.renderer.rules.link_open=(tokens,i)=>{
 const href=tokens[i].attrGet('href')
 const local=href.match(routePattern)
 if(local)return '<a data-route href="'+esc(postPath(local[1]))+'">'
 return url(href)?'<a target="_blank" rel="noopener noreferrer" href="'+url(href)+'">':'<a>'
}
md.renderer.rules.image=(tokens,i,options,env)=>{
 const token=tokens[i],src=token.attrGet('src')
 const index=src.match(/^attachment:(\d+)$/)
 const value=index&&env.images[Number(index[1])-1]
 const safe=value?esc(pic(value)):url(src)
 const width=env.widths[env.imageIndex++]
 const style=Number.isFinite(width)&&width>=0.01&&width<100?' style="width:'+width+'%;height:auto;max-height:none;margin-inline:0"':''
 if(!safe)return esc(token.content)
 return '<img data-zoom referrerpolicy="no-referrer"'+style+' src="'+safe+'" alt="'+esc(token.content||env.title)+'">'
}
md.renderer.rules.fence=md.renderer.rules.code_block=(tokens,i)=>{
 const code=tokens[i].content
 return '<pre><button data-copy>コピー</button><code>'+esc(code).replace(/("[^"\n]*"|'[^'\n]*'|\/\/[^\n]*|#[^\n]*)|\b(const|let|var|if|else|for|return|function|class|import|from|def|print|true|false|async|await|new|in|export|\d+)\b/g,(m,a)=>a?'<em>'+m+'</em>':'<b>'+m+'</b>')+'</code></pre>'
}
md.renderer.rules.text=(tokens,i,options,env)=>{
 const token=tokens[i],text=esc(token.content)
 if(token.inLink)return text
 const check=token.check===undefined?'':'<input type="checkbox" disabled'+(token.check?' checked':'')+'> '
 return check+text.replace(/(^|\s)[#＃]([\p{L}\p{N}_ー-]+)/gu,(m,gap,t)=>
  env.tags.includes(t)?gap+'<button class="tag" data-tag="'+t+'">#'+t+'</button>':m)
}
md.core.ruler.push('portal',state=>{
 state.tokens.forEach((block,i)=>{
  if(block.type!=='inline')return
  let inLink=false
  for(const token of block.children){
   if(token.type==='link_open')inLink=true
   if(token.type==='link_close')inLink=false
   token.inLink=inLink
  }
  const first=block.children[0]
  if(state.tokens[i-2]?.type==='list_item_open'&&first?.type==='text'&&/^\[[ xX]\](?:\s|$)/.test(first.content)){
   first.check=first.content[1]!==' '
   first.content=first.content.slice(3).trimStart()
  }
 })
})
// Portal posts often put a table between list prose and its continuation
// without blank lines. Only adjust the renderer input, never the stored text.
function tableBoundaries(body,onTable,synthetic){
 if(!body.includes('|'))return body
 const lines=body.replace(/\r\n?/g,'\n').split('\n')
 const output=[]
 let fence=''
 for(let i=0;i<lines.length;i++){
  const line=lines[i]
  const marker=line.match(/^ {0,3}(`{3,}|~{3,})/)
  if(marker||fence){
   if(!fence)fence=marker[1]
   else if(marker?.[1].startsWith(fence)&&line.trim()===marker[1])fence=''
   output.push(line)
   continue
  }
  const separator=lines[i+1]
  if(!line.includes('|')||!separator?.includes('|')||/^(?: {4}|\t| *>)/.test(line)){
   output.push(line)
   continue
  }
  const cells=row=>row.trim().replace(/^\||\|$/g,'').split('|')
  const alignment=cells(separator).map(s=>s.trim())
  if(!alignment.every(s=>/^:?-+:?$/.test(s))||
     cells(line.replace(/\\\|/g,'_')).length!==alignment.length){
   output.push(line)
   continue
  }
  if(output.at(-1)?.trim()){synthetic?.add(output.length);output.push('')}
  const firstLine=i
  const indent=line.match(/^ */)[0]
  output.push(line,indent+'|'+alignment.join('|')+'|')
  i++
  while(lines[i+1]?.includes('|')&&!/^ {0,3}(?:`{3,}|~{3,})/.test(lines[i+1]))output.push(lines[++i])
  onTable?.(firstLine,i)
  if(lines[i+1]?.trim()){synthetic?.add(output.length);output.push('')}
 }
 return output.join('\n')
}
md.renderer.rules.table_open=()=>'<div class="table-scroll" role="region" aria-label="表" tabindex="0"><table>'
md.renderer.rules.table_close=()=>'</table></div>\n'
// Markdown normally collapses consecutive blank lines. Restore only
// source gaps, not the parser-only separators around portal tables.
md.core.ruler.push('source_spacing',state=>{
 const synthetic=state.env.synthetic
 if(!synthetic)return
 const lines=state.src.split('\n'),out=[]
 let lastStart=-1
 for(const token of state.tokens){
  if(token.map&&token.type!=='inline'&&token.map[0]>lastStart){
   lastStart=token.map[0]
   let count=0
   for(let i=lastStart-1;i>=0&&!lines[i].trim();i--){
    if(!synthetic.has(i))count++
   }
   if(count){
    if(token.type==='list_item_open')token.attrSet('style','padding-top:'+count+'lh')
    else{
     const gap=new state.Token('source_gap','',0)
     gap.meta=count
     out.push(gap)
    }
   }
  }
  out.push(token)
 }
 state.tokens=out
})
md.renderer.rules.source_gap=(tokens,i)=>'<div aria-hidden="true" class="source-gap" style="height:'+tokens[i].meta+'lh"></div>'
function markdown(p){
 const legacy=bodyParts(p).filter(item=>item.legacy).map(item=>'![](attachment:'+(item.i+1)+')\n').join('')
 const synthetic=new Set()
 return md.render(tableBoundaries(legacy+(p.body||''),null,synthetic),{synthetic,images:p.images||[],widths:p.imageWidths||[],imageIndex:0,tags:allTags(p),title:p.title})
}
function meta(p){
 return `<small>${p.pin?'◆ ':''} ${p.date?date(p.date):''} ${admin?({draft:'下書き',private:'非公開',public:'公開'})[p.status]:''}</small>`
}
function appMeta(p){
 const v=info.get(p.id)
 const stamp=Number.isFinite(v?.updated)?new Date(v.updated).toLocaleString('ja-JP'):v?.day
 return versionLink(p)+(stamp?'　<small>アプリ更新 '+esc(stamp)+'</small>':'')
}
function detail(p){
 return `<article>${meta(p)}<h1>${esc(title(p))}</h1>${tags(p)}
 <section class="markdown-body">${markdown(p)}</section>
 ${kind(p)==='app'?`<p><span id="appMeta">${appMeta(p)}</span></p>`:''}
 ${p.links.map(l=>{
 const id=l.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&]|$)/i)?.[1]
 return `<a class="link" href="${url(l)}" target="_blank" rel="noopener">${esc(l)} ↗</a>${id?`<iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen></iframe>`:''}`
 }).join('')}<small>投稿の更新日　${date(p.updated)}</small></article>`
}

const drawer=$('#drawer')
const info=new Map()
const kind=p=>p.kind||'post'
const appName=p=>kind(p)==='app'&&info.get(p.id)?.name||title(p)
const cleanTags=items=>[...new Set(items.filter(Boolean).map(t=>t.trim().replace(/^[#＃]+/, '').trim().normalize('NFC')).filter(Boolean))]
const allTags=p=>cleanTags(p.tags)
function tagCounts(posts){
 const counts=new Map()
 for(const p of posts)for(const t of allTags(p))counts.set(t,(counts.get(t)||0)+1)
 return counts
}
const tags=p=>allTags(p).map(t=>`<button class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')
// Keep image syntax within code examples literal in both editors.
function* imageRefs(body){
 const pattern=/^ {0,3}(```+|~~~+)[^\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*(?=\n|$)|(?![\s\S]))|(`+)[^\n]*?\2|!\[([^\]\n]*)\]\((attachment:\d+|https?:\/\/[^\s<>"()]+)\)/gim
 for(const m of body.matchAll(pattern)){
  if(m[4])yield {source:m[0],alt:m[3],address:m[4],index:m.index}
 }
}
function bodyParts(p){
 const images=p.images||[], body=p.body||'', parts=[], used=new Set()
 let start=0
 for(const match of imageRefs(body)){
  const {source,alt,address}=match
  const local=address.startsWith('attachment:')
  const index=Number(address.slice('attachment:'.length))-1
  if(local&&!images[index])continue
  if(match.index>start)parts.push(body.slice(start,match.index))
  if(local){parts.push({value:images[index],alt});used.add(index)}
  else parts.push({remote:address,source,alt})
  start=match.index+source.length
 }
 if(start<body.length)parts.push(body.slice(start))
 // Pre-inline posts displayed their attachments above the Markdown.
 const legacy=images.map((value,i)=>({value,i,legacy:true})).filter(x=>!used.has(x.i))
 const result=[...legacy,...parts]
 let i=0
 for(const item of result)if(typeof item!=='string'){
  const width=p.imageWidths?.[i++]
  if(Number.isFinite(width)&&width>=0.01&&width<100)item.width=width
 }
 return result
}
function plainBody(p){
 return bodyParts(p).filter(x=>typeof x==='string').join('\n').trim()
}
const shotRecords=new Map()
const localPortal=['127.0.0.1','localhost'].includes(location.hostname)
function shotFor(p){
 const link=p.links?.[0]
 if(!portalShots.automatic(p))return
 const live=shotRecords.get(p.id)
 if(portalShots.matches(p,live)&&(!p.shot||Date.parse(live.at)>=Date.parse(p.shot.at))){
  return {...live,src:(localPortal?portalShots.base:'')+'shots/'+live.hash+'.webp'}
 }
 if(p.shot)return {...p.shot,src:localPortal?pic(p.shot.id,true):'shots/'+p.shot.hash+'.webp'}
}
async function loadShots(){
 try{
  const path=(localPortal?portalShots.base:'')+'shots.json'
  const r=await fetch(path,{cache:'no-store'})
  if(!r.ok)return
  const rows=await r.json()
  shotRecords.clear()
  for(const row of rows)if(/^[a-f0-9]{64}$/.test(row.hash))shotRecords.set(row.id,row)
  if(data&&!currentPost())render()
  window.dispatchEvent(new Event('shotsready'))
 }catch{}
}
loadShots()
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadShots()})
function thumbnail(p){
 if(p.thumbnailMode==='none')return ''
 const first=bodyParts(p).find(x=>typeof x!=='string'||x.trim())
 if(first&&typeof first!=='string')return first.remote||pic(first.value,true)
 return shotFor(p)?.src||''
}
function appUrls(p){
 if(kind(p)!=='app'||!url(p.links[0]))return {}
 try{
  const base=new URL(p.links[0])
  if(!base.pathname.endsWith('/')&&!base.pathname.split('/').pop().includes('.'))base.pathname+='/'
  return {version:p.versionUrl||new URL('version.json',base).href,history:p.changelogUrl||new URL('changelog/',base).href}
 }catch{return {}}
}
async function metadata(address,redirect='follow'){
 if(!address||!url(address))return
 try{
  const request=new URL(address)
  request.searchParams.set('_portal',String(Date.now()))
  const response=await fetch(request,{cache:'no-store',redirect,credentials:'omit',signal:AbortSignal.timeout(6500)})
  if(response.ok)return await response.json()
 }catch{}
}
// Read-only cards live outside the post database and its publication queue.
const ocBase='https://ryohakosako.github.io/ryohaoc/'
let characters=[],loadingCharacters=false,characterState='loading'
function ocURL(value){
 if(typeof value!=='string'||!value.startsWith(ocBase))return
 try{
  const u=new URL(value)
  if(u.href.startsWith(ocBase)&&!/%(?:2f|5c|2e|25)/i.test(u.pathname))return u
 }catch{}
}
// cards.json currently omits the heading. Only read the canonical public profile,
// never the optional destination edited in the portal.
const headingCache=new Map()
try{
 for(const [key,value] of JSON.parse(sessionStorage.getItem('ocHeadings')||'[]')){
  if(typeof value==='string'&&value.trim())headingCache.set(key,value)
 }
}catch{}
function headingSource(page,updated){
 const path=new URL(page)
 if(!path.pathname.startsWith('/ryohaoc/char/'))return ''
 if(!path.pathname.endsWith('/index.html'))path.pathname=path.pathname.replace(/\/?$/,'/index.html')
 path.searchParams.set('_oc',updated)
 return path.href
}
async function loadHeadings(items){
 const queue=items.filter(p=>p.headingSource&&!headingCache.has(p.headingSource))
 let changed=false
 const worker=async()=>{
  while(queue.length){
   const p=queue.shift()
   try{
    const res=await fetch(p.headingSource,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6500)})
    if(!res.ok)continue
    const template=document.createElement('template')
    template.innerHTML=await res.text()
    const heading=template.content.querySelector('h1')?.textContent.trim()
    if(!heading)continue
    headingCache.set(p.headingSource,heading)
    changed=true
    p.title=heading
    const card=main.querySelector('[data-id="'+p.id+'"]')
    if(card){
     card.querySelector('[data-character]').textContent=heading
     card.querySelector('.details').setAttribute('aria-label',heading+'の詳細')
    }
    if(currentPost()?.id===p.id)main.querySelector('article h1').textContent=heading
    if(admin)document.querySelectorAll('[data-oc-title="'+p.id+'"]').forEach(el=>el.value=heading)
   }catch{/* Keep the character name and retry on the next feed refresh. */}
  }
 }
 await Promise.all(Array.from({length:Math.min(4,queue.length)},worker))
 const sources=new Set(items.map(p=>p.headingSource))
 for(const key of headingCache.keys())if(!sources.has(key))headingCache.delete(key)
 try{sessionStorage.setItem('ocHeadings',JSON.stringify([...headingCache]))}catch{}
 return changed
}
async function refreshCharacters(){
 if(loadingCharacters)return
 loadingCharacters=true
 try{
  const rows=await metadata(ocBase+'cards.json','error')
  if(!Array.isArray(rows)){
   if(characterState==='loading'){
    characterState='error'
    if(characterRoute())render()
   }
   return
  }
  const next=new Map()
  for(const row of rows){
   const page=ocURL(row?.pageUrl),image=ocURL(row?.imageUrl)
   if(!page||!image||typeof row.id!=='string'||!/^[a-z][a-z0-9_-]{0,63}$/.test(row.id)||
      typeof row.name!=='string'||!row.name.trim()||!Number.isFinite(Date.parse(row.updatedAt)))continue
   image.searchParams.set('_oc',row.updatedAt)
   const id='oc:'+row.id
   const heading=typeof row.heading==='string'?row.heading.trim():''
   const source=heading?'':headingSource(page,row.updatedAt)
   next.set(id,{id,kind:'character',name:row.name,headingSource:source,title:heading||headingCache.get(source)||row.name,links:[page.href],imageUrl:image.href,
    tags:['オリキャラ'],status:'public',date:row.updatedAt,body:'',images:[]})
  }
  const cards=[...next.values()]
  if(characterState!=='ready'||JSON.stringify(cards)!==JSON.stringify(characters)){
   characterState='ready'
   characters=cards
   if(currentPost()&&!characterRoute())drawTags()
   else render()
  }
  const changed=await loadHeadings(characters)
  if(changed&&q.value&&!currentPost())render()
 }finally{loadingCharacters=false}
}
let refreshing
const refreshVisible=()=>{if(data&&!document.hidden)refreshApps()}
setInterval(refreshVisible,5*60*1000)
document.addEventListener('visibilitychange',refreshVisible)
window.addEventListener('pageshow',e=>{if(e.persisted)refreshVisible()})
window.addEventListener('online',refreshVisible)

async function refreshApps(){
 refreshCharacters()
 const snapshot=data
 if(refreshing===snapshot)return
 refreshing=snapshot
 let changed=false
 const apps=snapshot.posts.filter(p=>kind(p)==='app'&&p.status==='public')
 await Promise.all(apps.map(async p=>{
  const {version,history}=appUrls(p)
  if(!version)return
  let nameUrl
  try{nameUrl=new URL('app-info.json',version).href}catch{return}
  const old=info.get(p.id)
  const v=await metadata(version)
  const valid=typeof v?.version==='string'&&v.version.trim()
  const n=old?.name&&old.source===version&&old.version===valid?old:await metadata(nameUrl)
  if(data!==snapshot)return
  const next={source:version,history,version:valid||'',name:typeof n?.name==='string'?n.name.trim():'',
   updated:valid?Date.parse(v.updatedAt):NaN,day:typeof v?.updated==='string'?v.updated:''}
  if(!old||Object.keys(next).some(key=>!Object.is(next[key],old[key]))){
   info.set(p.id,next)
   changed=true
  }
 }))
 if(data!==snapshot)return
 refreshing=null
 if(!changed)return
 if(!currentPost())render()
 else{
  const meta=main.querySelector('#appMeta')
  if(meta)meta.innerHTML=appMeta(currentPost())
  // Refresh related cards without interrupting videos in the article.
  const related=main.querySelector('.cards')
  if(related)related.outerHTML=cards([...related.children].map(el=>data.posts.find(p=>p.id===el.dataset.id)))
 }
}
function versionLink(p){
 const v=info.get(p.id)
 if(!v?.version||kind(p)!=='app')return ''
 const updated=Number.isFinite(v.updated)?new Date(v.updated).toLocaleString('ja-JP'):v.day
 return `<a href="${url(v.history)}" target="_blank" rel="noopener noreferrer" class="version" title="更新履歴　${esc(updated)}">${esc(v.version)}</a>`
}
function characterLink(p){
 return ocURL(data.characterUrls?.[p.id])?.href||p.links[0]
}
function appendCharacterText(root,text){
 if(!text?.trim())return
 const block=document.createElement('div')
 block.className='characterText'
 block.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0'
 block.textContent=text
 root.append(block)
}
function characterDetail(root,p,href=characterLink(p),text=data.characterTexts?.[p.id]){
 root.insertAdjacentHTML('beforeend','<article><h1></h1>'+tags(p)+
  '<section><img data-zoom referrerpolicy="no-referrer" src="'+esc(p.imageUrl)+'" alt=""></section>'+
  '<a class="link" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(href)+' ↗</a>'+
  '<small>キャラクターの更新日　'+date(p.date)+'</small></article>')
 root.querySelector('article h1').textContent=p.title
 root.querySelector('article img').alt=p.title
 appendCharacterText(root.querySelector('article section'),text)
}
function cards(posts){
 return `<div class="cards ${list?'list':''}">${posts.map(p=>{
 if(kind(p)==='character')return '<div class="card" data-id="'+p.id+'">'+
  '<a class="face" href="'+esc(characterLink(p))+'" target="_blank" rel="noopener noreferrer">'+
  '<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(p.imageUrl)+'" alt="">'+
  '<div class="content"><h2 data-character></h2></div></a>'+
  '<footer><a class="details" data-route href="'+postPath(p.id)+'" title="キャラクターの詳細" aria-label="'+esc(p.title)+'の詳細">ⓘ</a></footer></div>'
 const cover=thumbnail(p)
 const external=!!url(p.links[0])
 const href=external?url(p.links[0]):postPath(p.id)
 const visual=cover?`<img loading="lazy" referrerpolicy="no-referrer" src="${esc(cover)}" alt="">`:''
 const labels=allTags(p)
 const summary=plainBody(p).replace(/(?:^|\s)[#＃]([\p{L}\p{N}_ー-]+)/gu,(m,t)=>labels.includes(t)?'':m).trim()
 const heading=(p.title||kind(p)==='app')?appName(p):summary.slice(0,42)||p.links[0]||'画像'
 const excerpt=summary.replace(/^```\w*\s*/,'').slice(0,110)
 return `<div class="card" data-id="${p.id}">
 <a class="face" href="${href}" ${external?'target="_blank" rel="noopener noreferrer"':'data-route'}>
 ${visual}<div class="content"><h2>${esc(heading)}</h2>
 ${!visual&&p.title?'<p>'+esc(excerpt)+'</p>':''}</div>
 ${p.pin?'<span class="pin" aria-label="固定" title="固定"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M6 2h12v2l-2 1v6l3 3v2h-6l-1 7-1-7H5v-2l3-3V5L6 4z"/></svg></span>':''}</a>
 <footer>
 ${external?`<a class="details" data-route href="${postPath(p.id)}" title="投稿の詳細" aria-label="${esc(appName(p))}の詳細">ⓘ</a>`:''}
 ${admin?`<button data-edit="${p.id}">${data.pending.includes(p.id)?'未送信・':""}${p.status==='public'?'編集':p.status==='draft'?'下書き':'非公開'}</button>`:''}
 ${versionLink(p)}</footer></div>`
 }).join('')}</div>`
}
const rootPath=location.pathname
const postPath=id=>rootPath+'?post='+encodeURIComponent(id)
const tagPath=name=>rootPath+(name?'?tag='+encodeURIComponent(name):'')
const characterRoute=()=>new URLSearchParams(location.search).get('post')?.startsWith('oc:')
const currentPost=()=>{
 const id=new URLSearchParams(location.search).get('post')
 if(characterRoute())return characters.find(p=>p.id===id)
 return id?data.posts.find(p=>p.id===id):undefined
}
$('.brand').href=rootPath
// Convert old bookmarks without adding a second entry to browser history.
function normalizeBookmark(){
 if(!location.href.includes('#'))return
 const fragment=location.hash.slice(1)
 let path=rootPath+location.search
 if(fragment)try{
  path=fragment.startsWith('tag/')?tagPath(decodeURIComponent(fragment.slice(4))):postPath(decodeURIComponent(fragment))
 }catch{}
 history.replaceState(history.state,'',path)
}
normalizeBookmark()
function navigate(path){
 if(location.pathname+location.search!==path)history.pushState(null,'',path)
 if(data)render()
 scrollTo(0,0)
}
function orderedTags(posts=data.posts){
 const counts=tagCounts(posts)
 const rank=new Map((data.tagOrder||[]).map((t,i)=>[t,i]))
 return [...counts.keys()].sort((a,b)=>(rank.get(a)??Infinity)-(rank.get(b)??Infinity)||
  counts.get(b)-counts.get(a)||a.localeCompare(b,'ja'))
}
const layout=$('.layout'),slot=$('#sideSlot'),sideTags=$('#sideTags'),menuButton=$('#menu')
function fitTags(){
 // Reserve four 192px cards with their three 16px gaps beside the measured sidebar.
 const css=getComputedStyle(layout)
 const available=layout.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
 const wide=available>=sideTags.offsetWidth+parseFloat(css.columnGap)+4*192+3*16
 if(menuButton.hidden===wide)return
 menuButton.hidden=wide
 slot.classList.toggle('compact',!wide)
 if(wide&&drawer.open)drawer.close()
}
const sidebarObserver=new ResizeObserver(fitTags)
sidebarObserver.observe(layout)
sidebarObserver.observe(sideTags)
let lastTags=''
function drawTags(){
 const html=['',...orderedTags(data.posts.concat(characters))].map(t=>
  '<button data-tag="'+esc(t)+'"'+(t===tag?' class="active" aria-current="page"':'')+'>'+
  (t?'#'+esc(t):'すべての投稿')+'</button>').join('')
 if(lastTags===html)return
 lastTags=html
 $('#tagList').innerHTML=$('#sideLinks').innerHTML=html
 fitTags()
}
menuButton.onclick=()=>drawer.showModal()
$('#dismiss').onclick=()=>drawer.close()
drawer.onclick=e=>{if(e.target.closest('a')||e.clientX>drawer.getBoundingClientRect().right)drawer.close()}
$('#toggleView').onclick=e=>{
 list=!list
 const button=e.currentTarget
 button.classList.toggle('listMode',list)
 button.title=list?'カードで表示':'リストで表示'
 button.setAttribute('aria-label',button.title)
 render()
}
function render(){
 const posts=data.posts
 const current=currentPost()
 tag=new URLSearchParams(location.search).get('tag')||''
 drawTags()
 if(characterRoute()){
  main.innerHTML='<a data-route href="'+tagPath(previousTag)+'">← 一覧へ</a>'
  if(!current){
   const message={loading:'読み込み中…',error:'キャラクター情報を取得できませんでした。',ready:'このキャラクターは現在公開されていません。'}
   main.insertAdjacentHTML('beforeend','<p>'+message[characterState]+'</p>')
   return
  }
  if(admin)main.insertAdjacentHTML('beforeend','<button data-oc-edit="'+current.id+'">'+(data.pending.includes(current.id)?'未送信・':'')+'編集</button>')
  characterDetail(main,current)
  return
 }
 if(current){
 const related=posts.filter(p=>p!==current&&allTags(p).some(t=>allTags(current).includes(t))).slice(0,3)
 main.innerHTML=`<a data-route href="${tagPath(previousTag)}">← 一覧へ</a> ${admin?`<button data-edit="${current.id}">${data.pending.includes(current.id)?"未送信・":""}編集</button>`:''}${detail(current)}${related.length?'<h2>関連投稿</h2>'+cards(related):''}`
 return
 }
 previousTag=tag
 const words=q.value.trim().normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
 const filtered=posts.concat(characters).filter(p=>{
  if(status==='missingShot'?(kind(p)==='character'||!p.links[0]||p.thumbnailMode==='none'||thumbnail(p)):status&&status!==p.status)return false
  const tags=allTags(p)
  if(tag&&!tags.includes(tag))return false
  if(!words.length)return true
  const text=[p.title,p.name,appName(p),p.body,...tags,...p.links,data.characterUrls?.[p.id],data.characterTexts?.[p.id]].join(' ').normalize('NFC').toLowerCase()
  return words.every(w=>/^[#＃]./.test(w)
   ?tags.some(t=>t.toLowerCase().startsWith(w.slice(1)))
   :text.includes(w))
 })
 const stamp=p=>kind(p)==='app'?info.get(p.id)?.updated:p.date?Date.parse(p.date):NaN
 filtered.sort((a,b)=>{
  if(!!a.pin!==!!b.pin)return Number(!!b.pin)-Number(!!a.pin)
  if(a.pin)return (a.pinOrder||1)-(b.pinOrder||1)
  const x=stamp(a),y=stamp(b)
  if(!Number.isFinite(x)||!Number.isFinite(y))return Number(Number.isFinite(y))-Number(Number.isFinite(x))
  return y-x
 })
 main.innerHTML=`<div class="bar">${tag?'<h1>#'+esc(tag)+'</h1>':''}
 ${admin?'<select id="status"><option value="">全状態</option><option value="public">公開</option><option value="draft">下書き</option><option value="private">非公開</option><option value="missingShot">リンク画像なし</option></select>':''}
 </div>${filtered.length?cards(filtered):'<p>該当する投稿はありません。</p>'}`
 const names=new Map(characters.map(p=>[p.id,p.title]))
 for(const heading of main.querySelectorAll('[data-character]')){
  const card=heading.closest('.card')
  heading.textContent=names.get(card.dataset.id)
  if(admin)card.querySelector('footer').insertAdjacentHTML('beforeend','<button data-oc-edit="'+card.dataset.id+'">'+(data.pending.includes(card.dataset.id)?'未送信・':'')+'編集</button>')
 }
 if(!tag&&!$('#status'))main.querySelector('.bar').remove()
 if(admin){$('#status').value=status;$('#status').onchange=e=>{status=e.target.value;render()}}
}
function home(){navigate(rootPath)}
q.oninput=()=>{if(characterRoute()||currentPost())navigate(tagPath(previousTag));else render()}
function restoreRoute(){
 normalizeBookmark()
 if(data)render()
 scrollTo(0,0)
}
window.onpopstate=restoreRoute
window.onhashchange=restoreRoute
document.addEventListener('click',async e=>{
 const link=e.target.closest('a.brand,a[data-route]')
 if(link){
  if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  if(link.matches('.brand')){drawer.close();q.value=status=''}
  navigate(link.pathname+link.search)
  return
 }
 const b=e.target.closest('button,img')
 if(!b)return
 const d=b.dataset
 if('tag'in d){
  drawer.close();q.value=status=''
  navigate(tagPath(d.tag))
 }
 if('copy'in d){try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='コピー済み'}catch{b.textContent='コピー失敗'}}
 if('zoom'in d){const z=$('#zoom');z.innerHTML=`<img src="${b.src}">`;z.showModal();z.onclick=()=>z.close()}
})
fetch(admin?'private.json':'posts.json').then(r=>r.json()).then(json=>{
 data=json;refreshApps()
 if(admin){const s=document.createElement('script');s.src='admin.js';document.body.append(s)}
 else if(location.hostname==='127.0.0.1')$('#local').innerHTML='<a href="admin">管理</a>'
 render()
}).catch(()=>main.textContent='読み込みに失敗しました。再読み込みしてください。')

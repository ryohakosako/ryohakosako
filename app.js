const $=s=>document.querySelector(s), main=$('main'),q=$('#q')
const admin=location.pathname.endsWith('/admin')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const url=s=>/^https?:\/\/\S+$/i.test(s)?esc(s):'#'
const date=s=>new Date(s).toLocaleDateString('sv-SE').replaceAll('-','.')
const title=p=>p.title||p.body.slice(0,42)||p.links[0]||'画像'
const pic=(v,small=false)=>typeof v==='string'?(admin?'private/':'images/')+v+(small?'-s':'')+'.webp':v[small?'small':'full']
let data,cat='',tag='',sort='date',dir=-1,list=false,status=''
function theme(t){
 document.documentElement.dataset.theme=t
 $('#theme').textContent=t==='dark'?'☀':'☾'
 localStorage.theme=t
}
theme(localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))
$('#theme').onclick=()=>theme(localStorage.theme==='dark'?'light':'dark')
function markdown(body){
 return body.split('```').map((part,i)=>{
 if(i%2){
 const code=part.replace(/^[\w+#.-]*\r?\n/,'')
 return '<pre><button data-copy>コピー</button><code>'+esc(code).replace(/("[^"\n]*"|'[^'\n]*'|\/\/[^\n]*|#[^\n]*)|\b(const|let|var|if|else|for|return|function|class|import|from|def|print|true|false|async|await|new|in|export|\d+)\b/g,(m,a)=>a?'<em>'+m+'</em>':'<b>'+m+'</b>')+'</code></pre>'
 }
 return part.split('\n').map(line=>{
 let h=line.match(/^(#{1,4}) /)
 let txt=esc(line.slice(h?h[0].length:0)).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>')
 txt=txt.replace(/\[([^\]]+)\]\((https?:\/\/[^\s<>"]+)\)|(https?:\/\/[^\s<>"]+)/gi,(_,label,a,b)=>`<a href="${a||b}" target="_blank" rel="noopener">${label||b}</a>`)
 return h?'<h3>'+txt+'</h3>':'<div>'+(txt||'<br>')+'</div>'
 }).join('')
 }).join('')
}
function meta(p){
 return `<small>${p.pin?'◆ ':''}${p.category?'<mark>'+esc(p.category)+'</mark>':''} ${date(p.date)} ${admin?({draft:'下書き',private:'非公開',public:'公開'})[p.status]:''}</small>`
}
const tags=p=>p.tags.map(t=>`<button class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')
function detail(p){
 return `<article>${meta(p)}<h1>${esc(title(p))}</h1>${tags(p)}
 ${p.images.map(v=>`<img data-zoom src="${pic(v)}" alt="${esc(p.title)}">`).join('')}
 <section>${markdown(p.body)}</section>
 ${p.links.map(l=>{
 const id=l.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&]|$)/i)?.[1]
 return `<a class="link" href="${url(l)}" target="_blank" rel="noopener">${esc(l)} ↗</a>${id?`<iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen></iframe>`:''}`
 }).join('')}<small>更新日　${date(p.updated)}</small></article>`
}
function cards(posts){
 return `<div class="cards ${list?'list':''}">${posts.map(p=>{
 const cover=p.images[p.cover]||p.images[0]
 return `<div class="card"><a href="#${p.id}">${cover?`<img loading="lazy" src="${pic(cover,true)}" alt="">`:p.art?art(p.art):''}
 <div class="content">${meta(p)}<h2>${esc(title(p))}</h2>${p.title&&p.body?'<p>'+esc(p.body.slice(0,120))+'</p>':''}</div></a>
 <footer>${tags(p)}${admin?`<button data-edit="${p.id}">編集</button>`:''}</footer></div>`
 }).join('')}</div>`
}
function render(){
 const posts=data.posts.filter(p=>!p.page)
 const current=data.posts.find(p=>p.id===location.hash.slice(1))
 const icons=['◇','⊞','▤','↗','✧','‹/›','✎','◷','⚑']
 $('aside').innerHTML=`<div class="side"><h4>カテゴリー</h4>${['',...data.categories].map((c,i)=>`<button data-cat="${esc(c)}" class="${!current&&cat===c?'active':''}"><i>${i?icons[i-1]||'•':'▦'}</i>${esc(c||'すべて')}<span>${posts.filter(p=>!c||p.category===c).length}</span></button>`).join('')}
 ${admin?'<button data-manage>＋ カテゴリー管理</button>':''}</div>
 <div class="side"><h4>ページ</h4>${data.posts.filter(p=>p.page).map(p=>`<a href="#${p.id}">${esc(title(p))}</a>`).join('')}
 <a href="https://ryohakosako.github.io/ryohaapp/">ryoha app ↗</a><a href="https://ryohakosako.github.io/ryohaapp/support.html">活動支援 ↗</a>
 ${admin?'<button data-sync>GitHub に再送 ↑</button>':''}</div>`
 if(current){
 const related=posts.filter(p=>p!==current&&(p.category&&p.category===current.category||p.tags.some(t=>current.tags.includes(t)))).slice(0,3)
 main.innerHTML=`<a href="#">← 一覧へ</a> ${admin?`<button data-edit="${current.id}">編集</button>`:''}${detail(current)}${related.length?'<h2>関連投稿</h2>'+cards(related):''}`
 return
 }
 const filtered=posts.filter(p=>(!cat||cat===p.category)&&(!tag||p.tags.includes(tag))&&(!status||status===p.status)&&q.value.trim().toLowerCase().split(/\s+/).every(w=>[p.title,p.body,p.category,...p.tags,...p.links].join(' ').toLowerCase().includes(w)))
 const key=p=>sort==='title'?title(p):p[sort]
 filtered.sort((a,b)=>Number(b.pin)-Number(a.pin)||dir*key(a).localeCompare(key(b),'ja'))
 main.innerHTML=`<div class="bar"><h1>${esc(tag?'#'+tag:cat||'すべての投稿')} <small>${filtered.length}件</small></h1>
 ${admin?'<select id="status"><option value="">全状態</option><option value="public">公開</option><option value="draft">下書き</option><option value="private">非公開</option></select>':''}
 <select id="sort"><option value="date">投稿日順</option><option value="updated">更新日順</option><option value="title">タイトル順</option></select>
 <button id="dir" title="昇順・降順">${dir===1?'↑':'↓'}</button><button id="grid" title="カード" class="${list?'':'active'}">⊞</button><button id="list" title="リスト" class="${list?'active':''}">☰</button></div>${filtered.length?cards(filtered):'<p>該当する投稿はありません。</p>'}`
 $('#sort').value=sort
 $('#sort').onchange=e=>{sort=e.target.value;render()}
 if(admin){$('#status').value=status;$('#status').onchange=e=>{status=e.target.value;render()}}
 $('#dir').onclick=()=>{dir*=-1;render()}
 $('#grid').onclick=()=>{list=false;render()}
 $('#list').onclick=()=>{list=true;render()}
}
function home(){location.hash='';render()}
q.oninput=home
window.onhashchange=()=>{render();scrollTo(0,0)}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,img,.brand')
 if(!b)return
 const d=b.dataset
 if('cat'in d||'tag'in d||b.matches('.brand')){
 cat=d.cat||'';tag=d.tag||'';q.value=status='';home()
 }
 if('copy'in d){try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='コピー済み'}catch{b.textContent='コピー失敗'}}
 if('zoom'in d){const z=$('#zoom');z.innerHTML=`<img src="${b.src}">`;z.showModal();z.onclick=()=>z.close()}
})
fetch(admin?'private.json':'posts.json').then(r=>r.json()).then(json=>{
 data=json
 if(admin){const s=document.createElement('script');s.src='admin.js';document.body.append(s)}
 else if(location.hostname==='127.0.0.1')$('#local').innerHTML='<a href="admin">管理</a>'
 render()
}).catch(()=>main.textContent='読み込みに失敗しました。再読み込みしてください。')

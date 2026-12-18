// Shared by the local editor, the capture worker and the daily Pages build.
globalThis.portalShots=(()=>{
 const base='https://ryohakosako.github.io/ryohakosako/'
 const restricted=/(^|\.)(x\.com|twitter\.com|t\.co|youtube\.com|youtube-nocookie\.com|youtu\.be|twitch\.tv|note\.com|note\.mu|facebook\.com|instagram\.com|threads\.net|threads\.com|tiktok\.com|fanbox\.cc|pixiv\.net|bsky\.app|misskey\.io|wick-sns\.com|deviantart\.com|patreon\.com|buymeacoffee\.com|ko-fi\.com|linkedin\.com|reddit\.com|discord\.com|stripe\.com|paypal\.com)$/i
 function policy(link){
  try{
   const u=new URL(link)
   if(u.protocol!=='https:'||u.port||u.username||u.password||!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)||restricted.test(u.hostname))return 'manual'
   return u.hostname==='ryohakosako.github.io'?'owned':'permission'
  }catch{return 'manual'}
 }
 function allowed(link,approved){
  const rule=policy(link)
  return rule==='owned'||(rule==='permission'&&approved===link)
 }
 function manual(p){
  if(p.manualCover||/^\s*!\[[^\]\n]*\]\((attachment:\d+|https?:\/\/[^\s<>"()]+)\)/i.test(p.body||''))return true
  return (p.images||[]).some((_,i)=>!(p.body||'').includes('(attachment:'+(i+1)+')'))
 }
 function interval(n=3){
  if(!Number.isSafeInteger(n)||n<0||n>36500)throw Error('更新間隔は0〜36500の整数で指定してください')
  return n
 }
 function next(at,days=3){
  if(!at||!days)return null
  // One run at 03:27 JST on the target calendar day, even if the previous run started late.
  const day=Math.floor((Date.parse(at)+9*3600000)/86400000)
  return new Date((day+days)*86400000-(5*60+33)*60000)
 }
 return {base,policy,allowed,manual,interval,next}
})()

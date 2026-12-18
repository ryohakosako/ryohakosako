function art(key){
 let seed=19
 const rnd=()=> (seed=seed*16807%2147483647)/2147483647
 let s=''
 const rect=(x,y,w,h,c,r=0)=>s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
 const circle=(x,y,r,c)=>s+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 const poly=(points,c)=>s+='<polygon points="'+points+'" fill="'+c+'"/>'
 const fire=key==='takibitimer'
 if(fire||key==='lowpolyru'){
 const palette=fire?['#101838','#152249','#23345c','#41446a','#754c66']:['#7057ae','#af74c4','#ef8aaf','#ffb38c','#ffda97']
 palette.forEach((c,i)=>rect(0,i*22,360,23,c))
 for(let i=0;i<75;i++)rect(rnd()*360,rnd()*86,rnd()*2+1,2,'#fff5cb')
 circle(246,fire?39:73,fire?16:32,'#fff4bd')
 if(fire)circle(239,34,15,palette[1])
 for(let j=0;j<3;j++)for(let x=0;x<360;x+=4){
 const y=Math.round((92+j*19-26*Math.sin(x/41+j*2)-rnd()*5)/4)*4
 rect(x,y,4,210, (fire?['#212c49','#141e37','#0b1125']:['#9961a0','#573e86','#312d65'])[j])
 }
 if(!fire){
 rect(0,130,360,70,'#b079be')
 for(let i=0;i<100;i++)rect(rnd()*360,130+rnd()*65,5+rnd()*38,3,i%3?'#9164b1':'#ffc293')
 }
 for(let i=0;i<33;i++){
 const x=rnd()*360,h=(Math.abs(x-180)/180)*(45+rnd()*99)+14,y=180-h
 for(let k=1;k<9;k++)rect(x-k*h/48,y+k*h/10,k*h/24,h/7,fire?'#090f20':'#241e4c')
 rect(x-3,y+h*.8,6,h*.2,'#181732')
 }
 rect(0,174,360,16,fire?'#080d1d':'#241e4c')
 if(fire){
 for(let i=6;i>0;i--)circle(180,144,i*15,'#ff681412')
 for(let i=0;i<25;i++)rect(152+rnd()*53,58+rnd()*81,3,4,'#ffad38')
 ;['#fd4923','#ff9323','#ffe568','#fffacb'].forEach((c,i)=>{
 const w=34-i*8
 poly('180,159 '+(180-w)+',143 '+(180-w*.8)+','+(142-w)+' 170,119 185,'+(149-w*2.5)+' 192,124 '+(180+w)+','+(143-w)+' '+(180+w)+',146',c)
 })
 for(let a of [14,-14])s+='<g transform="rotate('+a+' 180 158)"><rect x="139" y="152" width="82" height="13" rx="5" fill="#682c25" stroke="#ff8739" stroke-width="3"/></g>'
 }
 }else if(key==='tonepatterngen'){
 const colors=['#185c56','#fed86d','#f7815f','#fff0cd','#7dbcb1']
 for(let x=-12;x<360;x+=48)for(let y=-1;y<190;y+=48){
 const n=Math.floor(rnd()*5),c=colors[(n+1+Math.floor(rnd()*4))%5]
 rect(x,y,48,48,colors[n])
 if(rnd()<.4)circle(x+24,y+24,19,c)
 else if(rnd()<.5)poly(x+','+y+' '+(x+48)+','+y+' '+x+','+(y+48),c)
 else for(let k=0;k<4;k++)rect(x+12+(k%2)*24-10,y+2+Math.floor(k/2)*24,20,20,c,10)
 }
 }else{
 const [bg,fg,accent]=({ryohaoc:['#f6b8bf','#783f61','#ee7582'],taskboard:['#bcdedc','#147872','#f6c240'],nodecolor:['#292e46','#a59afa','#68dfce'],craftmemo:['#f1ce95','#956240','#ff946c'],bgconverter:['#accfff','#4455ad','#ffa680'],iroirokiroku:['#c3e5ba','#368468','#ffad66']})[key]
 rect(0,0,360,190,bg)
 for(let i=0;i<48;i++)circle(rnd()*360,rnd()*190,rnd()*3,'#ffffff80')
 if(key==='ryohaoc'){
 for(let x of [123,237])poly((x-22)+',91 '+x+',22 '+(x+42)+',82',fg)
 rect(98,53,164,111,fg,54)
 for(let x of [145,215]){circle(x,105,10,'#fff');circle(x+2,106,6,fg);rect(x-16,121,25,8,accent,4)}
 poly('173,117 187,117 180,124','#fff')
 }else if(['nodecolor','craftmemo'].includes(key)){
 for(let x of [50,230]){rect(x,92,80,4,fg);circle(x,94,10,accent)}
 poly('180,24 245,60 180,97 115,60','#fff')
 poly('115,60 180,97 180,169 115,132',fg)
 poly('245,60 180,97 180,169 245,132',accent)
 }else{
 rect(84,32,192,126,fg,12);rect(91,39,178,112,'#fff',7)
 for(let i=0;i<3;i++){rect(107,55+i*34,20,20,i===1?accent:fg,5);rect(141,61+i*34,108-i*13,8,fg,4)}
 }
 }
 return '<svg class="art" preserveAspectRatio="xMidYMid slice" viewBox="0 0 360 190" aria-hidden="true">'+s+'</svg>'
}

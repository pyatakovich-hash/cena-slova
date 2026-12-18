/* Load the existing data in the parent repository on a static HTTP server.
   On file:// the user can select events.json and brent.json locally. No upload. */
(()=>{
  const tags=['oil','Iran','Hormuz','war','peace','deal','energy','ships','gas','price','world','military'];
  const patterns=tags.map(w=>new RegExp('\\b'+w+'\\b','i'));
  function prepare(e,b){
    if(!Array.isArray(e.events)||!b.m5?.length)throw Error('Нужны events.json и brent.json');
    const rows=[],full=[];
    for(const event of e.events.filter(x=>x.type==='post'&&x.phrases?.length).sort((a,b)=>Date.parse(a.phrases[0].time)-Date.parse(b.phrases[0].time))){
      const phrase=event.phrases[0], ms=Date.parse(phrase.time), p=event.prices;
      const k=p?Math.round((ms-Date.parse(p.start))/60000):0;
      const read=n=>event.closed||!p||(p.step||60)!==60?null:p.values[k+n]??null;
      const ts=Math.floor(ms/1000), bits=patterns.reduce((a,re,i)=>re.test(phrase.text)?a+(1<<i):a,0);
      rows.push([ts,bits,...[5,15,30].map(n=>{
        const triple=[read(-n),read(0),read(n)];return triple.every(Number.isFinite)?triple:null
      })]);
      const window=Array.from({length:91},(_,i)=>read(i-30));
      if(window.every(Number.isFinite))full.push([ts,window])
    }
    if(!rows.length||!full.length)throw Error('Нет минутных окон');
    const samples=[.12,.93,.46,.85,.05,.72,.25,.6].map(q=>full[Math.floor(q*full.length)]).sort((a,b)=>a[0]-b[0]);
    const series=b.m5.filter(p=>p[0]>=b.m5.at(-1)[0]-1440);
    return {rows,tags,series,samples,updated:b.updated};
  }
  function ready(data){
    window.OilStudioData=data;
    document.getElementById('picker')?.setAttribute('hidden','');
    document.dispatchEvent(new CustomEvent('oilready'))
  }
  function picker(){
    const box=document.getElementById('picker');
    if(!box)return;
    box.hidden=false;
    box.querySelector('input').onchange=async ev=>{
      try{
        const files=Array.from(ev.target.files);
        const get=async name=>JSON.parse(await files.find(f=>f.name===name).text());
        ready(prepare(await get('events.json'),await get('brent.json')))
      }catch{box.querySelector('output').textContent='Выбери оба файла одновременно.'}
    }
  }
  if(window.OilStudioData)ready(window.OilStudioData);
  else if(location.protocol==='file:')picker();
  else Promise.all(['events','brent'].map(key=>fetch('../data/'+key+'.json').then(r=>r.json())))
    .then(([e,b])=>ready(prepare(e,b))).catch(picker)
})();


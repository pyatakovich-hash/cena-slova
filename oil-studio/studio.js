(()=>{
  'use strict';
  const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
  const source=url=>window.OilStudioAssets?.[url]||url;
  const covers=[['noir','obsidian','Обсидиан','Волк из чёрной нефти'],['ice','ice','Лёд','Кавычки из стекла'],['amber','amber','Янтарь','Капля над нефтяной гладью']];
  const effects=[
    ['drip','Струи нефти','Капли вытягиваются под собственным весом и отрываются от края стекла.'],
    ['fusion','Слияние капель','Маленькие капли огибают большую, сливаются с ней и снова отделяются.'],
    ['tide','Прилив','По нижней границе кадра катится волна. Подойдёт для перехода от басни к графику.'],
    ['echo','Эхо публикации','От центра расходятся кольца. Такой эффект можно запускать при выборе поста на графике.']
  ];
  let index=0,mode=0,rate=1;
  const film=$('film');
  function cover(i){
    index=(i+3)%3;
    const [n,t,s,alt]=covers[index],file='art/'+n+'.webp';
    document.documentElement.dataset.theme=t;
    film.setAttribute('theme',t);
    $('hero').src=source(file);$('hero').alt=alt;
    $('coverDL').href=source(file);$('coverDL').download=n+'.webp';
    $('heroNo').textContent='0'+(index+1)+' / 03 · '+s;
    all('[data-theme-id]').forEach((b,j)=>b.setAttribute('aria-pressed',index===j));
  }
  $('back').onclick=()=>cover(index-1);$('forward').onclick=()=>cover(index+1);
  all('[data-theme-id]').forEach((b,i)=>b.onclick=()=>cover(i));
  all('[data-mode]').forEach((b,i)=>b.onclick=()=>{
    mode=i;
    const [n,s,d]=effects[i];
    film.setAttribute('mode',n);film.setAttribute('aria-label',s);
    $('effect').textContent=s;$('tip').textContent=d;
    $('clip').href=source('motion/'+n+'.mp4');$('clip').download=n+'.mp4';
    all('[data-mode]').forEach((el,j)=>el.setAttribute('aria-pressed',i===j))
  });
  function pause(yes){
    film.toggleAttribute('play',!yes);film.toggleAttribute('paused',yes);
    $('play').textContent=yes?'▶':'Ⅱ';$('play').setAttribute('aria-label',yes?'Запустить':'Пауза');
    film.refresh()
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  if(reduce.matches)pause(true);
  reduce.addEventListener('change',e=>{if(e.matches)pause(true)});
  $('play').onclick=()=>pause(!film.hasAttribute('paused'));
  $('seek').oninput=e=>{pause(true);film.setAttribute('phase',e.target.value/1000)};
  film.addEventListener('oilframe',e=>$('seek').value=Math.round(e.detail*1000));
  $('speed').onclick=()=>{
    rate=(rate+1)%3;
    film.setAttribute('speed',[.5,1,1.5][rate]);
    $('speed').textContent=['0,5×','1×','1,5×'][rate]
  };
  $('capture').onclick=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=1920;canvas.height=1080;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(1920,1080);
    OilStudioRenderer(1920,1080)(pixels.data,effects[mode][0],film.phase,covers[index][1],film.light);
    ctx.putImageData(pixels,0,0);canvas.toBlob(blob=>{
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=effects[mode][0]+'-'+covers[index][1]+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    })
  };
  const viewer=$('viewer');
  all('[data-file]').forEach(b=>b.onclick=()=>{
    const file=b.dataset.file;
    $('large').src=source(file);$('save').href=source(file);$('save').download=file.split('/').pop();
    $('vTitle').textContent=$('large').alt=b.querySelector('img').alt;
    viewer.showModal()
  });
  viewer.querySelector('.close').onclick=()=>viewer.close();
  viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
  function show(){
    const d=window.OilStudioData;
    $('source').textContent='В выборке '+d.rows.length+' постов. Снимок данных от '+new Date(d.updated).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})+'. Время на графиках указано по Москве.';
    $('grid').hidden=false
  }
  if(window.OilStudioData)show();else document.addEventListener('oilready',show,{once:true})
})();

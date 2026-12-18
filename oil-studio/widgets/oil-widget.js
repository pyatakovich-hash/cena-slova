/* <oil-widget kind="ticker|minute|compare|clock|calendar|words|pulse">
   Load widgets/load.js first or provide window.OilStudioData. All selectors, IDs and event handlers live in the shadow root. */
(()=>{
  'use strict';
  if(!window.OilStudioData){document.addEventListener('oilready',install,{once:true});return}
  install();
  function install(){
  const D=window.OilStudioData;
  if(!D||customElements.get('oil-widget'))return;
  const day=t=>new Date((t+10800)*1000).toISOString(), dates=D.rows.map(r=>day(r[0]));
  const months=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  const date=t=>day(t).slice(0,10).split('-').reverse().join('.')+' · '+day(t).slice(11,16);
  const fmt=(v,n=2)=>v.toFixed(n).replace('.',','), signed=v=>(v>=0?'+':'−')+fmt(Math.abs(v));
  const count=n=>n+' '+(n%10===1&&n%100!==11?'пост':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'поста':'постов');
  const hours=Array.from({length:24},(_,i)=>dates.filter(s=>Number(s.slice(11,13))===i).length);
  const btn=(a,s,b)=>'<button type="button" data-pick="'+a+'" aria-pressed="'+b+'">'+s+'</button>';
  const tabs=(a,i)=>'<div class="tabs">'+a.map((s,j)=>btn(j,s,i===j)).join('')+'</div>';
  const svg=(s,w=400,h=112)=>'<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+s+'</svg>';
  const label=(a,b)=>'<div class="line label"><span>'+a+'</span><span>'+b+'</span></div>';
  const info=(a,b)=>'<div class="line"><strong>'+a+'</strong><span class="note">'+b+'</span></div>';
  function plot(points,focus,baseline,tx){
    const mx=Math.max(...points),mn=Math.min(...points), x=i=>8+384*(tx?tx[i]:i/(points.length-1)),y=i=>97-84*(points[i]-mn)/(mx-mn||1);
    let path='',area='';
    points.forEach((p,i)=>{
      let gap=i>0&&tx&&tx[i]-tx[i-1]>.004;
      if(gap)area+='L'+x(i-1)+' 106 Z';
      path+=(i&&!gap?'L':'M')+x(i)+' '+y(i);
      area+=(!i||gap?'M'+x(i)+' 106':'')+'L'+x(i)+' '+y(i);
    });
    return svg('<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="var(--cool)" stop-opacity=".38"/><stop offset="1" stop-color="var(--cool)" stop-opacity="0"/></linearGradient></defs>'+
       [14,55,96].map(y=>'<path d="M8 '+y+'H392" stroke="currentColor" opacity=".1" stroke-dasharray="2 5"/>').join('')+
       '<path d="'+area+'L392 106Z" fill="url(#fill)"/><path d="'+path+'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
       (baseline==null?'':'<path d="M'+x(baseline)+' 0V109" stroke="var(--gold)" stroke-dasharray="3 3"/><circle cx="'+x(baseline)+'" cy="'+y(baseline)+'" r="4" fill="var(--gold)"/>')+
       '<path d="M'+x(focus)+' 5V109" stroke="var(--cool)" opacity=".55"/><circle cx="'+x(focus)+'" cy="'+y(focus)+'" r="8" opacity=".28" fill="var(--cool)"/><circle cx="'+x(focus)+'" cy="'+y(focus)+'" r="4.5" fill="var(--cool)" stroke="currentColor"/>')
  }
  const style=`
  :host{display:block;color:var(--ink,#f5f5f7);font:500 15px/1.4 Inter,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums;--gold:var(--post,#ffb45e);--cool:var(--event,#9bbcff);--m:var(--mut,#b4bbc7);--edge:color-mix(in srgb,currentColor 14%,transparent);--fill:color-mix(in srgb,currentColor 6%,transparent)}
  *{box-sizing:border-box}button,input{cursor:pointer;font:inherit;color:inherit;accent-color:var(--gold);touch-action:manipulation}button{background:var(--fill);border:1px solid var(--edge);padding:7px 12px;border-radius:22px;font-size:13px;font-weight:600;min-height:34px}
  button[aria-pressed=true],button:hover{background:var(--ink,#eee);color:var(--bg,#090b0e)}
  :focus-visible{outline:2px solid var(--cool);outline-offset:3px}
  .line{display:flex;align-items:center;justify-content:space-between;gap:8px}.label,.note,small{font:500 12px/1.45 ui-monospace,Consolas,monospace;color:var(--m)}.label{margin-bottom:10px;letter-spacing:.04em}.note{text-align:right;max-width:54%}
  strong{font-size:clamp(26px,3vw,42px);letter-spacing:-.055em;line-height:1.1;font-weight:650}
  svg{display:block;width:100%;overflow:visible;margin:16px auto 6px}input{width:100%;margin:6px 0;height:20px}
  .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 0}.arrow{font-size:18px;padding:4px 12px}small{display:block;margin-top:15px}
  .gold{color:var(--gold)}.cool{color:var(--cool)}.bars{display:flex;height:100px;gap:3px;align-items:end;margin:16px 0 9px}.bars button{min-height:0;border:0;flex:1;height:100%;padding:0;border-radius:5px;background:none;display:flex;align-items:flex-end;position:relative}
  .bars i{display:block;flex:1;border-radius:6px 6px 2px 2px;background:linear-gradient(var(--cool),color-mix(in srgb,var(--cool) 42%,transparent))}
  .bars [aria-pressed=true] i,.bars button:hover i{background:var(--gold);box-shadow:0 0 15px color-mix(in srgb,var(--gold) 28%,transparent)}
  .rail{height:12px;border-radius:8px;background:var(--fill);margin:6px 0 17px}.rail i{display:block;height:100%;border-radius:8px;background:currentColor}
  .calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:14px 0;text-align:center}.calendar button{padding:2px 0;min-height:28px;border-radius:8px;border:1px solid transparent;background:color-mix(in srgb,var(--gold) var(--int),var(--fill));color:inherit}
  .calendar button[data-strong]{color:var(--bg,#090b0e)}.calendar button[aria-pressed=true],.calendar button:hover{border-color:var(--ink,#fff);box-shadow:0 0 0 1px var(--ink,#fff)}
  .calendar span{font-size:11px;color:var(--m)}
  .dial{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:12px}.dial svg{max-width:178px;margin:2px auto}.dial strong{font-size:32px}.dial small{margin-top:5px}
  `;
  class OilWidget extends HTMLElement{
    constructor(){super();this.attachShadow({mode:'open'});this.i=0;this.k=0;this.j=45}
    connectedCallback(){
      this.type=this.getAttribute('kind')||'minute';
      if(this.type==='compare'||this.type==='pulse')this.i=1;
      if(this.type==='clock')this.i=hours.indexOf(Math.max(...hours));
      if(this.type==='calendar'){this.i=1;this.j=17}
      if(this.type==='words')this.i=1;
      if(this.type==='ticker')this.j=D.series.length-1;
      if(this.initialized){this.render();return}
      this.initialized=true;
      this.shadowRoot.addEventListener('click',e=>{
        const el=e.target.closest('button');if(!el)return;
        const {step,pick,day}=el.dataset;
        if(step){const n=this.type==='calendar'?10:D.samples.length;this.i=(this.i+n+Number(step))%n;if(this.type==='calendar')this.j=1}
        else if(day)this.j=Number(day);else this.i=Number(pick);
        let query=step?'[data-step="'+step+'"]':day?'[data-day="'+day+'"]':'[data-pick="'+pick+'"]';
        this.render();this.shadowRoot.querySelector(query)?.focus({preventScroll:true})
      });
      this.shadowRoot.addEventListener("input",e=>{if(e.target.type!=='range')return;this.j=+e.target.value;this.render(true)});
      this.render()
    }
    render(scrub=false){
      let html='',control='',i=this.i,j=this.j;
      const arrow=(s)=>'<button type="button" class="arrow" aria-label="'+(s<0?'Назад':'Вперёд')+'" data-step="'+s+'">'+(s<0?'←':'→')+'</button>';
      const nav=s=>'<div class="line">'+arrow(-1)+'<b>'+s+'</b>'+arrow(1)+'</div>';
      const range=(n,s)=>'<input type="range" aria-label="'+s+'" min="0" max="'+n+'" value="'+j+'">';
      const picks=[5,15,30],win=picks[i],rows=D.rows.map(r=>r[2+i]).filter(Boolean);
      if(this.type==='ticker'){
        const a=D.series,v=a.map(p=>p[1]),delta=(v[j]/v[0]-1)*100;
        html=label('BRENT · USD',date(a[j][0]*60))+info(fmt(v[j])+' $','<b class="'+(delta<0?'cool':'gold')+'">'+signed(delta)+'%</b><br>к началу графика')+plot(v,j,null,a.map(p=>(p[0]-a[0][0])/1440));
        control=range(a.length-1,'Выбрать котировку')+label('−24 ч','Конец выборки')+'<small>Срез за 24 часа. Разрыв линии означает пропуск котировок.</small>'
      }else if(this.type==='minute'){
        const [t,a]=D.samples[i],min=j-30,delta=a[j]-a[30];
        html=nav(date(t))+ '<div style="height:18px"></div>'+info(fmt(a[j],3)+' $',(min>0?'+':'')+min+' мин · '+signed(delta)+' $')+plot(a,j,30);
        control=range(90,'Минута относительно поста')+label('−30 мин','+60 мин')+'<small>Янтарная точка отмечает пост. Разница в долларах дана к цене в этот момент. Пример '+(i+1)+' из 8.</small>'
      }else if(this.type==='compare'){
        const avg=k=>rows.reduce((s,r)=>s+Math.abs(r[k+1]/r[k]-1)*100,0)/rows.length,v=[avg(0),avg(1)];
        html=label('СРЕДНИЙ СДВИГ',count(rows.length))+v.map((n,k)=>'<div class="line"><span>'+(k?'После':'До')+' публикации</span><b>'+fmt(n,3)+'%</b></div><div class="rail"><i class="'+(k?'gold':'cool')+'" style="width:'+n/Math.max(...v)*100+'%"></i></div>').join('');
        control=tabs(picks.map(p=>p+' мин'),i)+'<small>Среднее абсолютное изменение Brent за '+win+' мин до и после поста. В выборке есть цены на всех трёх отметках.</small>'
      }else if(this.type==='clock'){
        const a=hours,m=Math.max(...a);
        html=info(count(a[i]),String(i).padStart(2,'0')+':00 – '+String(i).padStart(2,'0')+':59 МСК')+'<div class="bars">'+a.map((v,k)=>'<button type="button" aria-label="'+k+' ч, '+count(v)+'" data-pick="'+k+'" aria-pressed="'+(i===k)+'"><i style="height:'+Math.max(2,100*v/m)+'%"></i></button>').join('')+'</div>'+label('00 ч','23 ч');
        control='<small>Выбери час. Один столбец объединяет публикации за этот час по Москве во все дни выборки.</small>'
      }
      else if(this.type==='calendar'){
        const mo=i+3,off=(new Date(Date.UTC(2026,mo-1,1)).getUTCDay()+6)%7,N=new Date(Date.UTC(2026,mo,0)).getUTCDate();
        const a=Array.from({length:N},(_,k)=>dates.filter(s=>s.slice(5,10)===String(mo).padStart(2,'0')+'-'+String(k+1).padStart(2,'0')).length);
        html=nav(months[mo-1]+' 2026')+'<div class="calendar">'+['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(d=>'<span>'+d+'</span>').join('')+'<span></span>'.repeat(off)+a.map((v,k)=>'<button type="button" data-day="'+(k+1)+'" '+(v>=4?'data-strong':'')+' aria-label="'+(k+1)+' число, '+count(v)+'" aria-pressed="'+(k+1===j)+'" style="--int:'+Math.min(100,v*13)+'%">'+(k+1)+'</button>').join('')+'</div>';
        control=label(String(j).padStart(2,'0')+'.'+String(mo).padStart(2,'0')+' · '+count(a[j-1]),'За месяц · '+a.reduce((s,v)=>s+v,0))+'<small>Чем насыщеннее цвет, тем больше постов в этот день по Москве.</small>'
      }else if(this.type==='words'){
        const a=D.rows.filter(r=>r[1]&(1<<i)),pct=a.length/D.rows.length*100;
        html=label('СЛОВО В ПОСТАХ',fmt(pct,1)+'%')+info(D.tags[i],count(a.length))+'<div style="margin-top:13px" class="rail"><i class="gold" style="width:'+pct+'%"></i></div>';
        control=tabs(D.tags,i)+'<small>Доля публикаций, в которых встречается английское слово целиком. Повторы в одном посте не учитываются.</small>'
      }else if(this.type==='pulse'){
        const up=rows.filter(r=>r[2]>r[1]).length,down=rows.filter(r=>r[2]<r[1]).length,flat=rows.length-up-down;
        let n=0;
        html='<div class="dial">'+svg('<g transform="rotate(-90 100 100)">'+[up,down,flat].map((v,k)=>{
          const amount=v/rows.length*100,offset=n;n+=amount;
          return '<circle cx="100" cy="100" r="81" fill="none" stroke="'+['var(--gold)','var(--cool)','var(--m)'][k]+'" stroke-width="12" pathLength="100" stroke-dasharray="'+amount+' '+(100-amount)+'" stroke-dashoffset="'+(-offset)+'"/>'
        }).join('')+'</g><text x="100" y="102" text-anchor="middle" fill="currentColor" font-size="44" font-weight="600">'+rows.length+'</text><text x="100" y="126" text-anchor="middle" fill="var(--m)" font-size="15">'+count(rows.length).split(' ')[1]+'</text>',200,200)+'<div>'+['Выше','Ниже','Без сдвига'].map((s,k)=>'<div class="line" style="margin:8px 0"><span class="'+['gold','cool',''][k]+'">'+s+'</span><b>'+[up,down,flat][k]+'</b></div>').join('')+'</div></div>';
        control=tabs(picks.map(p=>p+' мин'),i)+'<small>Цена через '+win+' минут относительно минуты публикации. Выборка совпадает с парным сравнением.</small>'
      }
      if(scrub)this.shadowRoot.querySelector('section').innerHTML=html;
      else this.shadowRoot.innerHTML='<style>'+style+'</style><section aria-live="polite">'+html+'</section>'+control;
    }
  }
  customElements.define('oil-widget',OilWidget)
  }
})();


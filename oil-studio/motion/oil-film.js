/* Oil Studio • normalized height field. t is one complete cycle, in [0,1).
   Standalone browser script or CommonJS, zero dependencies. */
(function (host) {
  'use strict';
  const {sin,cos,sqrt,max,min,abs,exp,PI}=Math, tau=2*PI;
  const clamp=x=>x<0?0:x>1?1:x;
  function smooth(x){x=clamp(x);return x*x*(3-2*x)}
  function join(a,b,k){const v=max(k-abs(a-b),0);return max(a,b)+v*v/(4*k)}
  const oils = {
    obsidian: [[147,184,255],[248,153,67],[6,7,10]],
    ice: [[65,118,226],[209,236,255],[10,13,20]],
    amber: [[255,192,118],[255,122,25],[14,7,3]]
  };
  function renderer(w,h) {
    const stride=w+2, height=new Float32Array(stride*(h+2)), mask=new Uint8ClampedArray(w*h);
    const cols=new Float32Array(stride), X=w/h;
    // Each jet accumulates, stretches, pinches and releases one bead per period.
    const jets=[[.056,.105,.07,.43],[.17,.45,.067,.01],[.259,.11,.038,.86],[.424,.29,.048,.59],[.59,.14,.085,.1],[.745,.58,.069,.34],[.869,.24,.042,.21],[.952,.09,.063,.67]];
    function fill(mode,t,light) {
      const a=t*tau;
      for(let i=0;i<stride;i++){
        const x=(i-.5)/h;
        cols[i]=mode==='tide'
          ?.56+.122*sin(x*3.56+a+.24*sin(4*x-a))+.042*cos(x*8-a)+.021*sin(x*11+2*a)
          :.099+.034*sin(x*6.5+a)+.019*sin(15*x-a)+.012*cos(x*23+a);
      }
      const drops=jets.map(([cx,length,r,shift])=>{
        const p=(t+shift)%1, flow=smooth(p/.76), release=smooth((p-.73)/.21);
        const tip=.12+length*(.25+.75*flow-.75*release);
        const ball=.12+length*(.25+.75*flow)+max(0,p-.74)**2*18;
        return [cx*X,tip,r,ball,r*(.26+.70*flow),smooth((p-.64)/.18),p];
      });
      // Modulated surface normals are computed from adjacent height samples.
      const beads=[[X*.49+.10*cos(a),.49+.03*sin(a),.262],[X*.51+.39*sin(a),.495+.25*cos(a),.136],
        [X*.5+.535*cos(a),.51-.22*sin(2*a),.071],[X*.5-.455*cos(a-.3),.52+.29*sin(a+.75),.047],
        [X*.5+.465*cos(a+.24),.54-.24*sin(2*a+.28),.021],[X*.54+.30*sin(a-.25),.53+.33*cos(a-.1),.021]];
      for(let j=0;j<h+2;j++){
        let y=(j-.5)/h,k=j*stride, off=(j-1)*w-1;
        const drift=.003*cos(13*y-a)+.002*sin(21*y+2*a);
        for(let i=0;i<stride;i++){
          const x=(i-.5)/h;
          let d=-1,z=0;
          if(mode==='drip'){
            d=cols[i]-y;
            for(let n=0;n<drops.length;n++){
            const jet=drops[n];if(abs(x-jet[0])>.28)continue;
            const dx=abs(x-jet[0]+drift),r=jet[2],tip=jet[1],dy=max(y-tip,0),neck=smooth((tip-y)/max(.02,tip-.09));
            const stem=r*(.32+.6*neck*neck+.21*jet[5]*smooth((1-jet[6])/.14))+.003;
            const cap=r*(.38+.35*jet[5]*smooth((1-jet[6])/.14))-sqrt(dx*dx+(y-tip)**2);
            let pipe=join(stem-sqrt(dx*dx+dy*dy+.00008),cap,.025);
            d=join(d,pipe,.098);
            if(y>.01){
              const by=y-jet[3],ball=jet[4]-sqrt(dx*dx+.00007+by*by*(.82+.18*jet[5]));
              d=join(d,ball,.038);
              if(jet[6]>.74){
                const b2=y-jet[3]+.088;
                d=join(d,jet[4]*.255-sqrt(dx*dx+b2*b2),.016);
              }
            }
            }
          } else if(mode==='tide'){
            d=y-cols[i];
          } else if(mode==='fusion'){
            d=-2;
            for(let b=0;b<beads.length;b++){
              const bead=beads[b], dx=x-bead[0],dy=y-bead[1];
              d=join(d,bead[2]-sqrt(dx*dx+dy*dy+.35*bead[2]**2)+bead[2]*.15,b>2?.053:.124);
            }
          } else { // An oblique view of a shallow pool. Each pulse decays before the next loop.
            const dx=x-X*.5,dy=(y-.49)*2.48,r=sqrt(dx*dx+dy*dy+.00002);
            for(let wave=0;wave<2;wave++){
              const age=t+wave, s=r-age*1.43;
              const env=1/(1+48*s*s);
              z+=.016*cos(s*36-.45*age)*env*env*exp(-1.35*age)*smooth(age*13)*smooth((2-age)*3);
            }
            d=.08;
          }
          if(mode!=='echo'&&d>0){
            if(mode==='tide')z=.113*sqrt(d/(d+.13))+.014*sin(11*x+8*y+a)+.006*cos(18*y-6*x-a)+.004*sin(14*x-15*y+2*a);
            else if(mode==='fusion')z=.28*sqrt(d)*(.99+.04*sin(11*x+a)*sin(y*9-a));
            else z=.107*sqrt(d/(d+.115))+.0045*sin(8*y+a)*cos(14*x-a);
          }
          height[k+i]=z;
          if(j>0&&j<=h&&i>0&&i<=w)mask[off+i]=255*clamp(d*h+.5);
        }
      }
    }
    return function frame(pixels,mode,t,theme='obsidian',light=.5,back=false){
      fill(mode,t,light);
      const [cold,hot,ink]=oils[theme]||oils.obsidian;
      const ang=t*tau,slip=.1*sin(ang)+(light-.5)*.65;
      const isEcho=mode==='echo';
      for(let j=0,p=0;j<h;j++){
        const y=j/h;
        for(let i=0,ix=(j+1)*stride+1;i<w;i++,p++,ix++){
          const k=p*4,x=i/w,alpha=mask[p];
          let dark=0;
          if(back){
            const l=(x-.6)**2+(y-.39)**2;
            dark=14+46/(1+7*l)+5*x-9*y;
          }
          if(!alpha){
            pixels[k]=dark*.78;pixels[k+1]=dark*.88;pixels[k+2]=dark*1.16;pixels[k+3]=back?255:0;continue;
          }
          const nx=(height[ix-1]-height[ix+1])*.5*h,ny=(height[ix-stride]-height[ix+stride])*.5*h;
          const rz=2/(1+nx*nx+ny*ny);
          const rx=nx*rz+.17*(x-.5)-slip,ry=ny*rz+.20*(y-.5),front=smooth(rz);
          // Studio reflections: two rectangular softboxes, cool side light, narrow amber kick.
          const lx=rx+.31, ly=ry+.51-.17*rx;
          const panel=smooth((.34-abs(lx))/.13)*smooth((.13-abs(ly))/.085)*front;
          const key=(.76*panel+.24*front/(1+18*lx*lx+63*ly*ly));
          const line=ry+.32-.28*rx+.16*rx*rx;
          const strip=(.95/(1+1700*line*line)+.10/(1+40*line*line))/(1+6.2*(rx-.18)**2)*front;
          const blue=rx+.74+.31*ry;
          let coldR=(1.18/(1+530*blue*blue)+.26/(1+39*blue*blue))*(.64+.36*front)/(1+3.4*ry*ry);
          const gold=rx-.76+.19*ry;
          let warmR=(1.3/(1+845*gold*gold)+.21/(1+28*gold*gold))/(1+4*(ry-.19)**2);
          const lower=ry-.62+.16*rx;
          warmR+=.42/(1+1700*lower*lower)/(1+14*(rx-.26)**2);
          const rim=(1-front)*(.2+.26/(1+15*(rz-.25)**2));
          coldR+=rim*(.6-rx*.47)+.09*max(0,-ry);
          warmR+=rim*max(.0,rx+.08)*.79;
          if(isEcho){
            const band=ry+.17-.035*cos(x*6);
            coldR+=.56/(1+3200*band*band)/(1+8*(x-.26)**2);
            warmR+=.76/(1+5300*(ry-.19)**2)/(1+17*(x-.74)**2);
          }
          const white=255*(key+strip),v=back?alpha/255:1;
          pixels[k]=v*(ink[0]+white+cold[0]*coldR+hot[0]*warmR)+(1-v)*dark*.78;
          pixels[k+1]=v*(ink[1]+white+cold[1]*coldR+hot[1]*warmR)+(1-v)*dark*.88;
          pixels[k+2]=v*(ink[2]+white+cold[2]*coldR+hot[2]*warmR)+(1-v)*dark*1.16;
          pixels[k+3]=back?255:alpha;
        }
      }
      return pixels;
    }
  }
  if(typeof module!=='undefined'&&module.exports){module.exports=renderer;return}
  host.OilStudioRenderer=renderer;
  if(customElements.get('oil-film'))return;
  class OilFilm extends HTMLElement {
    static get observedAttributes(){return ['mode','paused','theme','phase','speed']}
    constructor(){
      super();this.phase=.21;this.light=.5;this.visible=false;this.last=0;
      this.attachShadow({mode:'open'}).innerHTML='<style>:host{display:block;overflow:hidden}canvas{display:block;width:100%;height:100%}</style><canvas width="640" height="360" aria-hidden="true"></canvas>';
      const canvas=this.shadowRoot.querySelector('canvas');
      this.ctx=canvas.getContext('2d');this.pixels=this.ctx.createImageData(canvas.width,canvas.height);
      this.frame=renderer(canvas.width,canvas.height);
      this.io=new IntersectionObserver(es=>{this.visible=es.at(-1).isIntersecting;this.refresh()});
      this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
      this.addEventListener('pointermove',e=>{let r=this.getBoundingClientRect();this.light=clamp((e.clientX-r.x)/r.width);if(!this.raf)this.paint()});
      this.refresh=this.refresh.bind(this);
    }
    connectedCallback(){this.io.observe(this);document.addEventListener('visibilitychange',this.refresh);this.reduce.addEventListener('change',this.refresh);this.refresh()}
    disconnectedCallback(){this.io.disconnect();cancelAnimationFrame(this.raf);document.removeEventListener('visibilitychange',this.refresh);this.reduce.removeEventListener('change',this.refresh)}
    attributeChangedCallback(k,o,v){if(k==='phase')this.phase=Number(v)||0;if(this.isConnected)this.refresh()}
    paint(){this.frame(this.pixels.data,this.getAttribute('mode')||'drip',this.phase,this.getAttribute('theme')||'obsidian',this.light);this.ctx.putImageData(this.pixels,0,0)}
    refresh(){
      cancelAnimationFrame(this.raf);this.raf=0;this.last=0;
      if(!this.visible||document.hidden)return;
      this.paint();
      if(this.hasAttribute('paused')||this.reduce.matches&&!this.hasAttribute('play'))return;
      const loop=now=>{
        if(!this.last)this.last=now;
        if(now-this.last>=1000/27){
          this.phase=(this.phase+min(now-this.last,150)*(Number(this.getAttribute('speed'))||1)/6000)%1;
          this.last=now;this.paint();
          this.dispatchEvent(new CustomEvent('oilframe',{detail:this.phase}));
        }
        this.raf=requestAnimationFrame(loop)
      };
      this.raf=requestAnimationFrame(loop)
    }
  }
  customElements.define('oil-film',OilFilm);
})(globalThis);


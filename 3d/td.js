// Tac Rooms 3D mode (demo, 12 Dec 2026; heights, stop plate, lights, start marks, shot from the dot and zoom ring 19 Dec). Opened from the planner's Test page by tapping the logo three times.
// Walk the stage inside the red shooting areas and passages, lean by pushing into the edge, aim, and shoot gel balls.
// Plan x runs across the lane (0-10 m), plan y down the lane (0-27 m). In 3D: X = x, Y up, Z = -y (downrange is -Z).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const FPS=380, V0=FPS*0.3048, BALL_R=0.00375, KD=0.5*1.2*0.47*Math.PI*BALL_R*BALL_R/0.00022, G=9.81;
const HOP=1, SPIN_T=1.2, HOP_P=0.5, DROP=1.2, LEAN=0.4, RUN=3.5, REACH=1.3, BODY_R=0.22, NOSE=0.15;   // NOSE: how close to a wall you can stand
const AJAR=15*Math.PI/180, TAP_OPEN=45*Math.PI/180, FULL=90*Math.PI/180;
const STYLES=['Duplex','German','Red dot','Circle dot','Horseshoe','Petals','Broken ring','Ring'];
const COLS=[['Green','#1fe048'],['Red','#ff2626'],['Black','#111111']];
// heights (m, to the middle of the target): silhouettes 1.2; poppers on the floor at the standard height for their size, or lifted by q.h
const MASS=1.2,FLOOR={popper:0.475,supermini:0.285};
function faceH(q){return q.type=='classic'||q.type=='mini'||q.type=='ns'?MASS:(q.h>0?q.h:(FLOOR[q.type]||MASS));}
// lights on popper-activated targets only: red = off, hits don't count; green = live, as soon as its popper is hit
const LAMP={red:'#ff2626',green:'#27ff5a'};
// zoom: two fingers that land in or on the dotted ring round the sight and spread apart zoom in, RING = its radius in px,
// ZPX = px of spread that multiplies the view by 2.7 (gentle to start, so 100 px is 1.6x and 300 px is the full 4.5x), ZMAX = the most it goes. Pushing the move stick (or WASD) puts the view back to normal.
const TOUCH=(navigator.maxTouchPoints||0)>0;   // no touch screen: no ring and no hint
const RING=75,ZPX=200,ZMAX=4.5,FOV=62,TAN0=Math.tan(FOV/2*Math.PI/180);
// ducking: the gaps in the window and slot walls (m, measured off the wall models). Push into one and your eye goes down to the
// middle of its gap, as far down as you push, the same way a lean works; DUCK_R = how far from the wall it still works
const GAP={window:[.92,1.47],slot:[1.28,1.47]},DUCK_R=0.8;
const PTS={classic:5,mini:5};   // A zone; C 3, D 1, steel 5, no-shoot or hostage -10
let SET={style:2,col:1,real:true,rel:false,hold:20,left:false,sound:true,voice:true,ping:true,eye:1.5,rmin:1,rmax:4,quiet:10,zoomed:false,walk:1,aim:1};   // walk, aim: sensitivity, 1 = normal.   // zoomed: they've used the zoom, so the hint stops showing on opening
try{Object.assign(SET,JSON.parse(localStorage.getItem('tr.3d')||'{}'));}catch(e){}
function saveSet(){try{localStorage.setItem('tr.3d',JSON.stringify(SET));}catch(e){}}

// ---------- sounds, all made in the phone (no sound files): the hub app's start beep and hit ping, the blaster, footsteps,
// the door handle rattling and the hinge creaking ----------
let AC=null,NOISE=null;
function ac(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return null;}}if(AC.state!='running')AC.resume();return AC;}
function noiseBuf(c){if(NOISE)return NOISE;const n=c.sampleRate,b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return NOISE=b;}
function noise(c,t,dur,type,f,q,gain){const s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=noiseBuf(c);fl.type=type;fl.frequency.value=f;fl.Q.value=q;
 g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);s.connect(fl);fl.connect(g);g.connect(c.destination);s.start(t,Math.random()*0.5);s.stop(t+dur+0.02);}
function tone(c,t,type,f0,f1,dur,gain){const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);if(f1!=f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
 g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+dur+0.02);}
const SFX={
 // gel blaster: a sharp puff of air with a low thump and a tick from the bolt
 shot:(c,t)=>{noise(c,t,0.085,'bandpass',1700,0.9,0.9);noise(c,t,0.025,'highpass',4500,0.7,0.3);tone(c,t,'sine',160,55,0.08,0.55);tone(c,t+0.002,'square',2900,2900,0.006,0.08);},
 step:(c,t)=>{noise(c,t,0.075,'lowpass',330+Math.random()*140,0.7,0.27);noise(c,t+0.01,0.03,'bandpass',1400,1.4,0.025);},
 // the same start beep and hit ping as the hub app
 beep:(c,t)=>{const o=c.createOscillator(),g=c.createGain();o.type='square';o.frequency.value=2350;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.5,t+0.003);g.gain.setValueAtTime(0.5,t+0.292);g.gain.linearRampToValueAtTime(0,t+0.3);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+0.31);},
 ping:(c,t)=>{const out=c.createGain();out.gain.value=0.14;out.connect(c.destination);[1,1.47,2.09,2.56,2.98].forEach((r,i)=>{const o=c.createOscillator(),g=c.createGain(),d=1.4-i*0.2;
  o.frequency.value=1060*r;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.6-i*0.08,t+0.001);g.gain.exponentialRampToValueAtTime(0.0001,t+d);o.connect(g);g.connect(out);o.start(t);o.stop(t+d+0.05);});}};
function door(k,delay){if(SET.sound)playClip(k,0.3,delay);}
function play(k,delay){if(!SET.sound&&k!='beep')return;const c=ac();if(!c)return;try{SFX[k](c,c.currentTime+0.005+(delay||0));}catch(e){}}
// recorded sounds: the voice calls, and the CEO's door recording cut in two at 0.5 s (the handle rattling, then the hinge creaking)
const CLIPS={handle:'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',creak:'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sg7i6sMaXGklN3suLZBEFXkjTWoE4FWGRCqMamKCyO1sLFTJ5fdexSyXpomMd9ZqwHY3KIyIz4kP021qs5XN9deo5LlCXq1le7td20pw0V3JUdOnfyObf7blmK313P0mZqrCMy7XOKy1cRFSOaqIJoIDiIYubWU6J6oIsioV0KpjN3VafVm9qVdWod+kjv5DUSVGY2/d/f/zYsRsICvO7v57Cn127J15FlYg6TWqLs9A66z0mzObgyW9xKhQgwTfggIgjy2YWcEPZYBTXs6Th2ZU72WHporZaO6PLKSHTHXAyJaZcYnzw0DBeDYBM80KChjFVFFB83zsjPWKZA4rdf/+PH1+QQpog/7sDzdIlzPrr6POv4NRqx+o187aH/7TOr3u6U+3KeW9/f37a+iQ44j/28P/82DEex7Rms4ieZAN1Zu4qyTEKhV2Ic7m2wrL1JIz2R8+wphwoKevzWs60NNhXRJs6PGZcyt2/coKj/1m+DR5JY6gbh6GDBUdA/Ko95nY5jTomAQOuDSluEAgeLSQkCR4w9bywfvvIWi6RgHAYEDB5DbhNIDJ66YVYLM6RqslWUukbJE8hAyleJMUNIT5MBhjAALJKLD1jyD+n8D/82LEjh5xdtJLT0AAgI2An8tQl2YTD8Mxh4ErR1tCnJxYYTYP6YCuxJ1dum5TqFgB7O46w2KKDHQ00x8E8HEzRlwz7gP2VGJ8+SeqBKJpTHEiRdPlcwX2z9NY4mK5un+2sMDqp+91Gr7QosOAk3GBGvQ7FMvFxLnm8ZyzTyuoWLfFc7at4ox4v7brJq2oTEqLvossD7k3d5NVkme4//NixKQ7JBbC+5l4AIunve3ialmzExP6au+83nm1I5LDp5pXUiPqt7+u4lI18R72h/cvxX4p5oe7YjYpreL2iv8QcRa7g9riy6mvFfQ7e8KNPCl01WVO0KgEAAQJpEiRIoosSlgaqrXkklW+ZIkQzHqoCAqx1VX2VVVeMyqqqqqoYCAgICAm1b9mZmVVUowEBAICJBUFQVKhqs6JQf/zYsRHHjF2qlvGGABdZUFQVBYGnxKDXEwNA0DQNfesFQVPFQVDX8GgaeWBoGga9n8GgZDSgaBoFQVrBYGgaUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/82DEXgAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',ready:'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAALAAAFykADQ0TExgYHh4eJCQpKS8vNDQ0OjpAQEVFS0tLUVFWVlxcXGJiZ2dtbXNzc3h4fn6Dg4mJiY+PlJSampqgoKWlq6uxsbG2try8wcHHx8fNzdLS2NjY3t7j4+np7+/v9PT6+v//AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCRwAAAAAAABcpYe86twAAAAAAAAAAAAAAAAD/81DEABjK0gwCGwYPEotCuVgGF8rIAiVYco2L7XzCCNKAFCd3fSn09zeUWgMcn6Bi4rohu8KIheaFoXmifN0sJ4lOABZVw4uuHNKaVFeE5+57mno7wRoT+5/6EjwuE78Sv1zd33PQQHwECPhn/+sNqr3bg+wV79Kn8eIYgLWoswmQ//NSxBEYcu40AHmGTZKVAu+IFlCp1oaxyenHOgoJFLLabCXFx4Q5zCF8wbJlpEJIovVgrjlTmv07KEEtSR0O8Vz57h2RM82VEXN/7C7SP/Vyl4TvHdOjmEtiGmHoWrrcpwtAFxx7NatmYkK4YCM+cyg1/br6Zs+pI9ASZiyPiHqUdcn/81LEJRqa2jQAwMxcYYHw3tSJ2b9d31VyfBAvkSUYS+y1WkUdhztsVMwZdFM774uN+3kQWzZv1JOrdqzZd29fd3EvbR5+sYe7s+UgzfrHlWZpNcsgtYPUCExrSH6mtqE+hy0+MRwTYTipIwOu3pfJ36TsUGuKZyByk+5UNFyVR7yDuv/zUMQwF6rmNAB4RrAGw2pkSZeUgy6oxsblo5+qbw1h1QqinBjYRXnWaY78MxjbIHqxvwqsVAeoIWdMysrquVNxZTRpXKr1tFSqrhLpD9bDm3kSle5t62z3jvuv6nMz/2d7b3Nx9jEjPUF/4dz8M9wZsWjm6bZwogXc3qSoTfs2N8n/81LERhpC8jAAwMxdNZ/vsvZ+EDCWGS8vvttzdvCycW/U2vJ0EdKQwq5yjKaz4pL5ImmmgCzpiuE79DjRbqT+kfMpp7HDtsMXYdf/zoqpvg6EklRxQSXMMzQ74T5MhCebzHvCzrXb7G2pCUiSKz6p5KGuos+68PpgxSDX5a3eCjZ2wf/zUsRTG1LiMADAzJ0b7aZzG1F72Lt/j3U3fOPuadNlpNZpOebDv2oMtgxBpwjHOTRYYLGKnEFvu/8/d//TPfFwWjvACi6jsn8ECA2owpWJycwF0cgEAgutEMCMnXRzRBiCPSwBAACUE3oDYCCQLmwoybDBOkGOmANECCBYSIDADj5I//NQxFsiouJEIGDSmcJE6RA5KLalqGCNoUGSOaO0azD0mJo8nBhec0mIOm9BcC58NqJ6gcFzTCmL8s4/OtSBwJkPI7OoWDuRX6X/0b+3b/UGwtNycJoRSVuTAx8ohKJ+RDGzBf37nXb0qDFQSENRvq5DlAXQgYsYScplAo8OyZmWh//zUsRFKJL2bAApn0WOMJOGW4rJ1IBXvDBEDxUYByo8n66iOc0ZRqtuVDBQuBvnOLg6QwfA4CzLGn3OLAgoWcmsxzkdzMywn2dnfVU7SqFOq0iEjTZuLTGbhYDnSQ4GyI5HIcEBk8CaAeIq+Xmb///////Y4HcyOFhzBm3eG7cISfVb//NQxBgfEu6UAAvTiQpDVKMUNxc1A/V7Q3K+OqnFmooFO2rs+CqM8qi4DzVsVDJh9FIyLIjhIPvikMke4wjZtCmG0lJiAHROtEPit8DBA0UblA4gg9BCCxImGxOqTCyALB8nRyCgIDhslJxAYC5OuAdqG1v/38ZAIG3/fiZjqTOk5P/zUsQQHPq2yl5IzTKykPCSREgVkTpwYWI29r2SOJm1100OrF2/TWiMAI/55KV7wnMFQqAgk2K+f58EAkXz5QJgbMmpMj22b7t+/qZftJ1z4SIOdmbm/W3527+I++L8Zj3NFhwRhcVCd///yZcPzqBHm+u2+8ZAAG3+lrTseAERJNIJ//NSxBIeU57KXjIE/1iDiEYHxWTJ4eHhgIxFPlhsWmosfbuf/GuIDiILRV9/xGd8SxklkUPuL/vrn27aZsUtRrnDpEIeUz38Krkq1+iUqRwKjqxioZFnu9/qdHvK5EqEVUCHDkHd3t/xZ7///+iDKgAeLgMVH1e2u3AAC7/ggPgbKxH/81DEDhxq1sZWSND6M5YvcYqHEaiKl417IwUqao5AwgkahUoE4gF/K8wYN5P+ehws315Xuik/aZXiOJNRRSxUkJRqltKzvxcXr6zfdHXlb9NUpdTMUt3zz/c8xx1OU8Y5B9FmDbOmCZP1f/8PnwyXSpvdLvryoI25lSBQ4czkfq8e//NSxBEcQbLGVtJGjkUGUICwFjJiRoOHqTaXIxWJ9TtdH2mkiA/UCIQGXOkJplXf3Fn3DIaTzvmevMgyhRJOpNlI3/zbVswEwqhRvUBCoiBoeATvxL3HiolCZ0s/lqw0o8ODpIVBqn///kRKGlaTZFp5WSdArPGh2EYRC50OEFc3ENz/81DEFhnQ7qcO5lBQHCAxUJzAWPTIOAZsyRx025FfsStld+JwFdrO3Vmg3CNGaxJJkOL6LTp87zalnq8EL3NCYlCh4ioiMLYJlktCql5la6hW2fcihi2E/2eJRsNFagzmiHVVpeB+4hGxgyBYWicWyYsMSMB5SqKMNhDjT3a0Fs4v//NSxCMZkSKl1t4QNOuUqwUPGUeAEDf4gGq2JY+g7CEdWos3jWb4H18izXLCGHWg7LYecrNRYFQ9Fwyd0LGRXcyesFUG7FAQ1VUHhiQ0LNpqIijk0nVy0D/z0KiKPI6oCR4yAoWc3y0YaUwV5n+ToM0s7RAZqWoBNUep/+RiujwZBBj/81LEMhoxvsZWwkbLsNab1CN2/70O8mbhxaVzruZHuBlvwr6EROd0g3f7+ZWkNgI/o9J/DDHo7xz+rPLO6feo2CX2PmGpNdHy0lAyx18BkzauoZhaghMfNOI2MMfI1JmGyoOZPwTpM25kAh0elIUYMIsDO3NZ5/GGwhE29G+SdlxMPv/zUMQ/GXkqzlbLxu7Ju+gyIZDxPoGLMjA6nVv4M71+XJRp1jfyx5g2OcCJkCM6P/yriFUAgTqUSTgH9xni6gRecuQwGIiTbU16JjpczY0OAo1qVikVuszZ4OCHAwiBaYusL6oq/YB8ChzEYyBpaDIrzlR2Imz+3TeRJ3a3m/5uvzf/81LEThoiBrY208rSX0zEARzMcXMar/+8iixwYOAyCD6C7//wpFalCBOgvlKBvV2DAZ4X6feOP0NByzKYUdIRD7cZIY/p9LxgBk228GxWe85QvaRyoE7e+GvnFvPTiCjX2uYu/4IKxYSbVOhexuXzPqjtQ5TEGDVNGhVgbWJq2QZWpv/zUsRbGcGquZbLyprdRUCVP/bEJgqbhulAkZRkm6Sbgd5fxL1PZPe9C/Mf23NfqZkMEAw2jrYBAFVEeHRNY+4OPTOmXzRldfrplRlDhhW2ggKJnYrUmRXQ08rJX/6VZXMUU7sFpOxkW5n1PlIXlV1LzXRHbp//9DNIGV0kfiq1Rh6A//NQxGoZouLOXsMEssskuA/91jYuin6qOgtGxnBCCsVy63doNqrgJ3dB8NWwYBqa+93qk51ypNYsZaM3OkGZWuyyO567GZEt16mohHWCEjncHVkHTTo1VdnRXRnILaYvHZFV///fglWgwt4M0i5KzZBfvcDnbKCM/pBYzNJQMomD0//zUsR4GSrOwZ7CxM5SippGOHt4tgqQNLXiaFvVZ31s2LYsjqltB1Rw/vhNctoFpEm5zEYrvX36e3X31TvdDEcpTNkW9rOr6LsYiIfWzKaR2MpqM3/3TXWKM0xEiLHAlWEBJ0EZpJ8B+OioFPAkSAeW2uYaLv3kocJFpaS+CuSnf2sN//NQxIkZWtagdtMK6QgMEdsWKagoao75E1P0B0eWRu9O2I963pKGOKONfcH+7AsR/r9r/Sm0qwolZB////om3y1SmvlMYG/3e6HrMoSjQpILMk2qCCsApTcBVoGjl9DIYg4waQzLxoNGEAplYC9UbR5MSGzXydiWEGgAQDgiuuC/HP/zUsSYGkj6pl7TzI0u2SEqiEIylUwd6Fx2I6gwCWNCtSRkHOdeELPxZY192W9RwYBvnWdariuD+2vfq9VO6uQtnr0XdFVyDh3CgbnYDZypXszuk60IW9nYlGyADnEq/t/o/toDYpAxiOrg0kYCgDAAgDoH9qSskZj/AgWFVvDwakOD//NSxKQjct6VltvE1LCd5xniZmaqgRWgXCCRwx5NJgqZmJ9C/m8H2L3yfHVMtKR0tlkSQarZmysEIDk14ch2DRiKWcAynToBA56Yf1eIsPtutWhu//kiOnRIR3ySDc6fiv7rmRResIgWUSeIAol2xH1H+yfNkVEDzIWFIHLyCgRAfCT/81DEjCXiQpI23hDUEB5yrIZ8CkBUNH6KAxILiIUbdwH//qoJcgIg4EDgZnA3MrLK29xv0dIpK/Zp2l0XJmXr7U2l33qGXvUMa7EP+khysnUrIyxCeQLk6BZttQSwAGK0RhjEjz2yduHyEJ5HIXtdNinOMLrQzcrLjP///p/q1I3d//NSxGkd0lbWXsJHGnKwtnGSEHRGS/lmpNVb6mo07+JjcvAtWE2hdENLEnS+CYRotUPDpQDIX8TQcT6uHCN+/bo2c3CoDCt8jDETCQRhQAiNmoTmCYsFCVEVZFEUmU2yywOhyWCgXFA6FLlqpDwMh8uKHjQ2bCgutUnb+G3DHLdTgAD/81DEZxk5Uuo+eFMOAHi5wMr1gRADgG5W01/AsCVhygdK8MUw76UIUAyeeMXZm5anNajxhLb0KruURb2RRw4FoBWYbMVaTy8aRzDYSMPI5A8lTTS8FiU6pT25WJTsiMBwLAGdFhM0REizgmdiaz5IFmiKAod7Zp18uA3qsncPaoYj//NSxHcaQWKyRtMMjCyNGKySDC3BdGB37oo0qSSTujj94LSEP4IEO9IXkbU1dBIUlc3vqp3mkHOjEQ6iYOMJO7JRjvuRiEaQOAhz2sp3aQOOOAN5ON6YINKHAuH3XcXSgAgJjjYIGT2SMrAMsbVEF4dM5LsUAGthUXJgCH7DYVGFf5X/81LEhBl55sm2wYrKuJPfRc1lTYauQCk86lf/vP/8h/9z/I3SJEr2tiiMHnEppAwoaPPHyIfHGzBKNDZVVVaLHWuWeV5NQ6W+UyXRIkiIlvIRk6rNV//ZEoJAHCCUU5BgwtDInjkoPV1Cqt5mIyKdmA/9eSrdSCm5FGSwUoZjIYdVuf/zUMSUHmpuqbbaRPwzu/NSkILytlBCJ8mjtafS8k93AHoEB8hg+CivLwsntzD2qh+dH3KyIwdbm9PQYyqYcY0IE76SZu0P8++0y6XZS7Axp4LbVpGLMSW9BLm31ISjoH52G5jtVrrqQPGUGWS4RqSM4X9jpMTfplwGJrpAqzXySK7/81LEjxlyZtZ+wUcWdbezlbVqo6kT9OwkYzuUawx3FaoGj0ESGZTHlXypchRBmUxU7zuVqqj/a4sVTUlQgrKqiLGptHHPx3hL82+KQLl21ITjgHM6RGc0uEm4pPsLcbPCINzita7fAhe4IVWEBXDspQj/MiU6e/+WtRf/89pYsKnNo//zUMSfGdpmub7SSq88HB6i9KV/++ZL7kHPKJzN5KqGjlLne9O37brPRcMfMzT7spgyMFDKiJy+eWSkqQY//AACqBnLGtmGL50TWXUam0xfx+ogBItaqdkiFHjqUPShkUs9LHxCTby0f9arX6JakkDoMsVk0eQoDRQXUSkiwhgpoZD/81LErBmCUq2+yMy+ram/BvWNQhPYhRfzn2///sKV6UWPDFGMl3a59sUQj6ctf6kAJxy30ABvAVgK4egWOCaEVyMePdWlo783G20w1PMStHP/+uYxIYKexUgodi6KoIcIKDHWcwRgxI8EzJQ04rcrNX6qXSelDodvU72+nypUhxMRcv/zUsS8Gjl+gR7bEEWzqQrMj9Ls/rGoJMaiGQmo2v2qAqKikBg+W1Xq8XUS5hnyvy5zvFqP43mfgRYh0DwYqN7///6QaYj78/bGaXLo6yhRzYbsFeWNbkRIIako9IkcsM03Pbfj65S3yAMGGcxqoa6f/0eZVMgvGMyhC4ppl0l+oPel//NQxMkZSq5+XmDK9Z/dui/dm2FjI37g1702ak7jzHKzbyZTIiFtYUllpGpa7f//KVbPzZfBOCU0moMxTdyLTUJSrTXe0qqxNyRcQgoKiIUokspK0wLzm2a9TR6RFR4VzAq5Cd/n/Zfdx2/acNx9nDVoUWDco2K+kUynlqfEtuK+S//zUsTYGWJeaax5hN2rmDGPm7r6scVKHZGnRxDWPAGnaubhuGIn0KKOSNnGSf//flV2vchKxCCJCS6stdUtT6Xvxvf7qr1JdkocSWC2QWuKasvV014bLrpTnNpkmSP5srlWe7z1eb7rL2NempdFIq4rs68XXn19KFLlt5u3BkDnH/zK//NSxOgd4q5QIMJMvW1rO0skBeAWmQx9V5OzGKUpNHFmyEydJhNm4y6i+J6WOazSaKKFpNUkcYtjjFZra7uLayGYOjmG0KYdBZBCuhVEu3mhaBu0JdhyIYm21OQ5TI4G9XSzJUrEZqjfoph46RsjVfKxqzdVrVxbLKzQ0aLLIsLTD5T/81DE5hvCekgAwZJdyvT91cIYLYjfgwqFTkSqfylNuZmMjYcGSCpKBVfW+Zf/IWS8z/2dwyEZc00Tfq+nOTJBE5ieczHIHvRNioiM+KlM06LZP2MQ0WQru1xdTj4vd2oyN095Ymg8mbrpVpB8xI0pnvI8emRqUYd1mXhRbB+yDLuK//NSxOweitIwAMJQUdukIdBCX1VK0mcoZq/8MfVM1QO1smYbItMsIqncrrq/S9lN0EpjZ5R9vqWlydTSggalS/7Ky/CFmKJwiWxrJ05thRqOKvSGCbMxb4m17HnXei9op7tDXgmACq1Hkj5M2Js/EyHfkrW+lCKi5IGNHL61MfCtzgD/81DE5xwa3iwAwMyVAsqmRwhojy37O7tJJo1yB3gIxPCNXUuLjw4cKscpch02c4dUTTLLb6ZWIOa8GqhF8Mh5GV3ILswgfO3V4mgJxNRRd1ZGllJoIGH6fgGnQL375pHKlJAsolx6JFqgpHsqMY1HEiJn2SSpDxTMRPSCYmsN00qK//NSxOsc6vIoAMDMmC3aFeS8deD4lDGbwPMbx/fJ3VzLTkWdPt83IjxK1M6VWkWvr29IMqCa4dhyqGT6doX4XD51QcSp/pZp6mSHIo4W+z5mcZ8M/SWx9whuQkkY1ETYw4sjavSkyubaBZn+EjqRJq25UXN9ZyF5OHfzUcojSosqj0L/81LE7R5S6iQAyMyYwYcOaFSBgonIZVZqxmW8/PCiYx1VVmY7AzN/GP9qUPpf0KRIkUecSSNBQCAQCAdbZYlX9VWz5wllVVVWm7hyyOHV/MzMzOGosSJJduaiUkxyUlESMmo56o2Nw5NE5Ijm5X856fPKOOSScFCWqiUyoa6zorVMQf/zUMTpHAr2JADAzLxNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/81LE7R1a1gAAwMyYVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==',standby:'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'},CLIPBUF={};
function playClip(kind,gain,delay){const c=ac(),b64=CLIPS[kind];if(!c||!b64)return;
 const go=buf=>{const s=c.createBufferSource(),g=c.createGain();g.gain.value=gain==null?0.9:gain;s.buffer=buf;s.connect(g);g.connect(c.destination);s.start(c.currentTime+(delay||0));};
 if(CLIPBUF[kind]){go(CLIPBUF[kind]);return;}const t=atob(b64),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);
 c.decodeAudioData(u.buffer).then(buf=>{CLIPBUF[kind]=buf;go(buf);}).catch(()=>{});}
function rankV(x){return (/en[-_]US/i.test(x.lang)?0:10)+(/google/i.test(x.name)?0:1);}
function speak(txt,kind){if(!SET.voice)return;let started=false,fell=false;
 try{const s=window.speechSynthesis;if(s&&window.SpeechSynthesisUtterance){if(s.speaking||s.pending)s.cancel();const u=new SpeechSynthesisUtterance(txt),vs=(s.getVoices()||[]).filter(x=>/^en/i.test(x.lang)).sort((a,b)=>rankV(a)-rankV(b));u.rate=1.05;u.lang=vs[0]?vs[0].lang:'en-US';if(vs[0])u.voice=vs[0];
  u.onstart=()=>{started=true;if(fell){try{s.cancel();}catch(e){}}};s.speak(u);}}catch(e){}
 setTimeout(()=>{if(!started&&kind){fell=true;playClip(kind);}},400);}

// ---------- small geometry helpers (plan coordinates) ----------
function inPoly(p,pts){let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if((a[1]>p[1])!=(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function nearOn(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy,u=L2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L2)):0;return [a[0]+u*dx,a[1]+u*dy];}
function dist(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1]);}
function segX(p,q,a,b){const c=(o,u,v)=>(u[0]-o[0])*(v[1]-o[1])-(u[1]-o[1])*(v[0]-o[0]);const d1=c(a,b,p),d2=c(a,b,q),d3=c(p,q,a),d4=c(p,q,b);return d1*d2<0&&d3*d4<0;}
function v3(x,y){return new THREE.Vector3(x,0,-y);}

// ---------- crosshairs (same eight as the design sheet) ----------
function arc(r,a0,a1,sw){const f=a=>[r*Math.cos(a*Math.PI/180),r*Math.sin(a*Math.PI/180)],p=f(a0),q=f(a1),big=((a1-a0+360)%360)>180?1:0;
 return `<path d="M${p[0].toFixed(2)} ${p[1].toFixed(2)} A${r} ${r} 0 ${big} 1 ${q[0].toFixed(2)} ${q[1].toFixed(2)}" fill="none" stroke="C" stroke-width="${sw}" stroke-linecap="round"/>`;}
function reticle(i){const four=(r0,r1,w)=>[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>`<line x1="${a*r0}" y1="${b*r0}" x2="${a*r1}" y2="${b*r1}" stroke="C" stroke-width="${w}"/>`).join('');
 switch(i){
  case 0:return four(18,50,4.5)+'<line x1="-18" y1="0" x2="18" y2="0" stroke="C" stroke-width="1"/><line x1="0" y1="-18" x2="0" y2="18" stroke="C" stroke-width="1"/>';
  case 1:return '<line x1="-50" y1="0" x2="-14" y2="0" stroke="C" stroke-width="5"/><line x1="14" y1="0" x2="50" y2="0" stroke="C" stroke-width="5"/><path d="M-2.6 50 L-2.6 9 L0 0 L2.6 9 L2.6 50 Z" fill="C"/>';
  case 2:return '<circle r="3" fill="C"/>';
  case 3:return '<circle r="28" fill="none" stroke="C" stroke-width="4"/><circle r="5" fill="C"/>'+four(28,40,4);
  case 4:return arc(30,135,45,5)+'<circle r="3" fill="C"/>';
  case 5:return [45,135,225,315].map(a=>`<path d="M6 0 Q14 -6 23 -5 Q25.5 0 23 5 Q14 6 6 0 Z" fill="C" transform="rotate(${a})"/>`).join('');
  case 6:return arc(26,240,300,3)+arc(26,20,80,3)+arc(26,100,160,3)+'<circle r="3" fill="C"/>';
  default:return '<circle r="30" fill="none" stroke="C" stroke-width="2"/><circle r="4.5" fill="none" stroke="C" stroke-width="1.6"/><circle r="1.4" fill="C"/>';}}
function reticleSvg(i,c){return reticle(i).replace(/"C"/g,'"'+c+'"');}

// ---------- assets: one pack, each asset a root at the origin ----------
// The models are fetched as plain bytes and handed to the loader, so nothing is fetched from a data: address (some hosts
// block that). On the website they come as tr_assets.glb; where .glb files can't be served, as base64 in tr_assets.b64.json.
let packP=null;
async function glbBytes(){for(const f of ['./tr_assets.glb','./tr_assets.b64.json']){let r;try{r=await fetch(new URL(f,import.meta.url).href);}catch(e){continue;}if(!r.ok)continue;
  let buf;if(f.endsWith('.glb'))buf=await r.arrayBuffer();else{let j;try{j=await r.json();}catch(e){continue;}const t=atob(j.b64||''),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);buf=u.buffer;}
  const h=new Uint8Array(buf,0,Math.min(4,buf.byteLength));if(h.length==4&&h[0]==0x67&&h[1]==0x6c&&h[2]==0x54&&h[3]==0x46)return buf;}
 throw new Error('the model file is missing');}
// The shade cloth is modelled as a thin box round the timber, so its flat top and bottom ends lie exactly on the timber's faces in the
// window and slot openings and the two flicker. Cloth has no end face there, so those go; the front, back and sides stay.
function trimCloth(m){const g=m.geometry,p=g.attributes.position,ix=g.index;if(!ix)return;const keep=[];for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2),y=[p.getY(a),p.getY(b),p.getY(c)];if(Math.max(...y)-Math.min(...y)>.002)keep.push(a,b,c);}
 if(keep.length&&keep.length<ix.count)g.setIndex(keep);}
function pack(){if(!packP){packP=glbBytes().then(b=>new GLTFLoader().parseAsync(b,'')).then(g=>{const m={};g.scene.children.slice().forEach(c=>{m[c.name]=c;if(/^(wall|window|slot)$/.test(c.name))c.traverse(x=>{if(x.isMesh&&x.material&&/ShadeCloth/i.test(x.material.name))trimCloth(x);});});return m;});packP.catch(()=>{packP=null;});}return packP;}
function roleOf(o){while(o){if(o.userData&&o.userData.role)return o.userData.role;o=o.parent;}return '';}

const CSS=`#td3{position:fixed;inset:0;z-index:80;background:#0b0716;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,Roboto,Arial,sans-serif;color:#efe7ff;overflow:hidden}
#td3 canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#td3 .xh{position:absolute;left:50%;top:50%;width:120px;height:120px;margin:-60px 0 0 -60px;pointer-events:none;filter:drop-shadow(0 0 1px rgba(0,0,0,.6))}
#td3 .zr{position:absolute;left:50%;top:50%;width:170px;height:170px;margin:-85px 0 0 -85px;pointer-events:none;opacity:.5;transition:opacity .15s;filter:drop-shadow(0 0 1px rgba(0,0,0,.7))}
#td3 .zr.on{opacity:1}
#td3 .zh{position:absolute;left:50%;top:50%;width:260px;height:260px;margin:-130px 0 0 -130px;pointer-events:none;opacity:0;transition:opacity .35s}
#td3 .zh.show{opacity:1}
#td3 .zh svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#td3 .zh .f{fill:rgba(34,228,255,.35);stroke:#22e4ff;stroke-width:2.5}#td3 .zh .l{stroke:#22e4ff;stroke-width:3;stroke-linecap:round;fill:none;opacity:.75}
#td3 .zh .fa{animation:trza 2.2s ease-in-out infinite}#td3 .zh .fb{animation:trzb 2.2s ease-in-out infinite}
@keyframes trza{0%{transform:translate(-13px,11px);opacity:0}15%{transform:translate(-13px,11px);opacity:1}65%,80%{transform:translate(-82px,69px);opacity:1}100%{transform:translate(-82px,69px);opacity:0}}
@keyframes trzb{0%{transform:translate(13px,-11px);opacity:0}15%{transform:translate(13px,-11px);opacity:1}65%,80%{transform:translate(82px,-69px);opacity:1}100%{transform:translate(82px,-69px);opacity:0}}
#td3 .zh p{position:absolute;left:50%;top:228px;transform:translateX(-50%);margin:0;width:max-content;max-width:88vw;background:#12051fee;border:1px solid #22e4ff;border-radius:12px;padding:8px 12px;text-align:center;font-size:15px;font-weight:700;line-height:1.35;color:#fff;box-shadow:0 0 12px rgba(34,228,255,.4)}
#td3 .zh p small{display:block;font-size:12.5px;font-weight:400;color:#cbbfe6}
@media(prefers-reduced-motion:reduce){#td3 .zh .fa{animation:none;transform:translate(-60px,50px)}#td3 .zh .fb{animation:none;transform:translate(60px,-50px)}}
#td3 .hud{position:absolute;left:8px;top:8px;background:#12051fcc;border:1px solid #4a3470;border-radius:8px;padding:6px 9px;font-size:12px;line-height:1.45;pointer-events:none;max-width:60%}
#td3 .hud b{color:#22e4ff}
#td3 .btns{position:absolute;right:8px;top:8px;display:flex;gap:6px}
#td3 button{background:#1d0f33;color:#efe7ff;border:1px solid #4a3470;border-radius:8px;padding:8px 11px;font-size:14px;font-weight:700}
#td3 button.on{background:#ff2e97;border-color:#ff2e97;color:#fff}
#td3 .stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border:2px solid rgba(34,228,255,.5);border-radius:50%;display:none;pointer-events:none}
#td3 .stick i{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(34,228,255,.45)}
#td3 .prompt{position:absolute;display:none;transform:translate(-50%,-120%);background:#12051fee;border:1px solid #22e4ff;color:#22e4ff;border-radius:14px;padding:7px 11px;font-size:13px;font-weight:700;white-space:nowrap;box-shadow:0 0 10px rgba(34,228,255,.5)}
#td3 .panel{position:absolute;right:8px;top:52px;width:min(320px,calc(100% - 16px));max-height:calc(100% - 64px);overflow:auto;background:#12051ff2;border:1px solid #ff2e97;border-radius:10px;padding:10px;display:none;font-size:13px}
#td3 .panel h4{margin:10px 0 6px;font-size:12px;letter-spacing:2px;color:#ffd23f;text-transform:uppercase}
#td3 .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
#td3 .grid button{padding:4px;background:#b7b2a6;border-color:#4a3470}
#td3 .grid button.on{outline:3px solid #ff2e97;background:#b7b2a6}
#td3 .grid svg{width:100%;height:46px;display:block}
#td3 .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0}
#td3 input[type=number]{background:#140a26;color:#fff;border:1px solid #4a3470;border-radius:6px;padding:6px;font-size:16px}
#td3 .tip,#td3 .load{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);background:#000c;border:1px solid #ff2e97;border-radius:16px;padding:8px 14px;font-size:13px;text-align:center;pointer-events:none;width:max-content;max-width:90%}
#td3 .load{bottom:auto;top:50%}
#td3 .rb{background:#1d7a32;border-color:#3fbf63;letter-spacing:.5px;padding:8px 10px}
#td3 .rb.stop{background:#c62828;border-color:#ff6b6b}#td3 .rb.wait{background:#444;border-color:#666}
#td3 .clock{position:absolute;left:50%;top:6px;transform:translateX(-50%);font:800 32px/1 system-ui,Roboto,sans-serif;font-variant-numeric:tabular-nums;color:#fff;text-shadow:0 0 8px #000,0 0 14px #ff2e97;pointer-events:none;display:none}
#td3 .msg{position:absolute;left:0;right:0;top:34%;text-align:center;font:900 italic 34px/1.1 system-ui,Roboto,sans-serif;color:#ffd23f;text-shadow:0 0 10px #000,0 0 18px #ff2e97;pointer-events:none}
#td3 .msg span{display:inline-block}#td3 .msg span.pop{animation:trpop .9s cubic-bezier(.2,.8,.3,1) both}
@keyframes trpop{0%{transform:scale(.2);opacity:0}35%{transform:scale(1.6);opacity:1}100%{transform:scale(.85);opacity:1}}
#td3 .bigr{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(11,7,22,.45)}
#td3 .bigr .go{font:900 italic 44px/1 system-ui,Roboto,sans-serif;padding:30px 54px;border-radius:22px;background:#1d7a32;border:2px solid #3fbf63;color:#fff;box-shadow:0 0 24px rgba(63,191,99,.6);animation:trpop .6s cubic-bezier(.2,.8,.3,1) both}
#td3 .res{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100% - 20px));max-height:calc(100% - 30px);overflow:auto;background:#12051ff5;border:1px solid #22e4ff;border-radius:12px;padding:12px 14px;display:none;box-shadow:0 0 18px rgba(34,228,255,.35)}
#td3 .res .hf{font:900 48px/1 system-ui,Roboto,sans-serif;text-align:center;color:#3f5}#td3 .res .hfl{text-align:center;color:#a99bd0;font-size:12px;margin-bottom:8px}
#td3 .res table{width:100%;border-collapse:collapse;font-size:14px}#td3 .res td{padding:5px 2px;border-bottom:1px solid #2a1d42;text-align:right}#td3 .res td:first-child{text-align:left}
#td3 .res td small{color:#a99bd0}#td3 .res tr.tot td{font-weight:800;font-size:16px}#td3 .res .row{justify-content:center;margin-top:10px}`;

let RUNNING=null;
export function open(opt){if(RUNNING)return;RUNNING=new Game(opt);}

class Game{
 constructor(opt){this.opt=opt;this.onClose=opt.onClose;const st=opt.stage||{};this.st=st;this.panel=st.panel||opt.panel||1;
  const root=this.root=document.createElement('div');root.id='td3';window.__tr3d=this;
  root.innerHTML=`<style>${CSS}</style><canvas></canvas><svg class="xh" viewBox="-60 -60 120 120"></svg><svg class="zr" viewBox="-85 -85 170 170"><circle r="${RING}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 9.82"/></svg><div class="zh" aria-hidden="true"></div>
   <div class="hud"></div><div class="btns"><button data-k="run" class="rb">READY</button><button data-k="set" aria-label="Settings">&#9881;</button><button data-k="close" aria-label="Close 3D">&#10005;</button></div>
   <div class="clock"></div><div class="msg"><span></span></div><div class="res"></div><div class="bigr"><button class="go">READY</button><button data-k="walk">Walk the stage instead</button></div>
   <div class="stick"><i></i></div><div class="prompt">Tap to open</div><div class="panel"></div><div class="load">Loading the stage&hellip;</div>`;
  document.body.appendChild(root);this.cv=root.querySelector('canvas');this.xh=root.querySelector('.xh');this.zr=root.querySelector('.zr');this.zh=root.querySelector('.zh');if(!TOUCH)this.zr.style.display='none';this.zoom=this.zoomT=1;this.pinch=null;this.hudEl=root.querySelector('.hud');this.prompt=root.querySelector('.prompt');this.panelEl=root.querySelector('.panel');this.stickEl=root.querySelector('.stick');
  this.drawReticle();this.resetScore();this.run={st:0,id:0};this.runB=root.querySelector('.rb');this.bigEl=root.querySelector('.bigr');this.clockEl=root.querySelector('.clock');this.msgEl=root.querySelector('.msg');this.resEl=root.querySelector('.res');
  this.bigEl.addEventListener('pointerdown',e=>{e.stopPropagation();ac();});this.bigEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;this.bigEl.style.display='none';if(b.classList.contains('go'))this.startRun();});
  this.resEl.addEventListener('pointerdown',e=>e.stopPropagation());this.resEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k=='again'){this.resEl.style.display='none';this.showBig();}else{this.resEl.style.display='none';this.restart();}});
  root.querySelector('.btns').addEventListener('pointerdown',e=>{e.stopPropagation();ac();});
  root.querySelector('.btns').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;if(k=='close')this.close();else if(k=='run')this.runBtn();else this.togglePanel();});
  this.panelEl.addEventListener('pointerdown',e=>e.stopPropagation());
  this.prompt.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();if(this.promptDoor)this.tapDoor(this.promptDoor);});
  pack().then(a=>{this.build(a);root.querySelector('.load').remove();this.tip('Left thumb: move. Right thumb: aim. Tap: fire. Double tap the crosshair to change it.'+(this.walls.some(q=>GAP[q.type])?' Push into a window or slot to duck, move to stand up.':''));if(TOUCH&&!SET.zoomed)this.zoomHint();this.loop();})
   .catch(e=>{console.error(e);root.querySelector('.load').textContent='The 3D models couldn’t load ('+((e&&e.message)||e)+'). Close and try again.';});}

 // ---------- the stage ----------
 build(A){const st=this.st,P=this.panel;
  const R=this.renderer=new THREE.WebGLRenderer({canvas:this.cv,antialias:true});R.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  const S=this.scene=new THREE.Scene();S.background=new THREE.Color('#1b1626');S.fog=new THREE.Fog('#1b1626',30,70);
  this.cam=new THREE.PerspectiveCamera(FOV,1,0.03,120);this.cam.rotation.order='YXZ';
  S.add(new THREE.HemisphereLight('#fff7ee','#40384a',1.6));const sun=new THREE.DirectionalLight('#ffffff',1.6);sun.position.set(4,9,3);S.add(sun);
  // floor: the lane with a 1 m grid, darker floor round it
  const gc=document.createElement('canvas');gc.width=gc.height=128;const g=gc.getContext('2d');g.fillStyle='#d9d3c2';g.fillRect(0,0,128,128);g.strokeStyle='rgba(0,0,0,.13)';g.lineWidth=2;g.strokeRect(0,0,128,128);
  const tx=new THREE.CanvasTexture(gc);tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.repeat.set(10,27);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;
  const lane=new THREE.Mesh(new THREE.PlaneGeometry(10,27),new THREE.MeshLambertMaterial({map:tx}));lane.rotation.x=-Math.PI/2;lane.position.set(5,0,-13.5);S.add(lane);
  const outer=new THREE.Mesh(new THREE.PlaneGeometry(60,80),new THREE.MeshLambertMaterial({color:'#3a3442'}));outer.rotation.x=-Math.PI/2;outer.position.set(5,-0.002,-13.5);S.add(outer);
  const back=new THREE.Mesh(new THREE.PlaneGeometry(12,4),new THREE.MeshLambertMaterial({color:'#2a2433'}));back.position.set(5,2,-27.3);S.add(back);
  this.hit=[];this.solid=[];this.inst=[];this.doors=[];this.balls=[];
  // shooting areas and passages: a faint red floor and red fault lines where they don't join another area
  this.zones=(st.areas&&st.areas.length?st.areas:[{pts:[[3,.3],[7,.3],[7,2.6],[3,2.6]]}]).map(a=>a.pts);
  const zm=new THREE.MeshBasicMaterial({color:'#d43c3c',transparent:true,opacity:.16,depthWrite:false});
  this.zones.forEach(pts=>{const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));const m=new THREE.Mesh(new THREE.ShapeGeometry(sh),zm);m.rotation.x=-Math.PI/2;m.position.y=0.003;S.add(m);});
  A.fault.updateMatrixWorld(true);const fb=new THREE.Box3().setFromObject(A.fault),fsz=fb.getSize(new THREE.Vector3()),fc=fb.getCenter(new THREE.Vector3()),flAlongZ=fsz.z>fsz.x;
  const fl=new THREE.Group(),fk=A.fault.clone(true);fk.position.set(-fc.x,0,-fc.z);fl.add(fk);
  this.zones.forEach((pts,zi)=>{for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],L=dist(a,b);if(L<.05)continue;const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   if(this.zones.some((o,oi)=>oi!=zi&&(inPoly(m,o)||o.some((p,k)=>dist(nearOn(m,p,o[(k+1)%o.length]),m)<.05))))continue;
   const f=fl.clone();const len=flAlongZ?fsz.z:fsz.x;if(flAlongZ){f.scale.z=L/len;f.rotation.y=Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/2;}else{f.scale.x=L/len;f.rotation.y=Math.atan2(b[1]-a[1],b[0]-a[0]);}
   f.position.copy(v3(m[0],m[1]));S.add(f);}});
  // walls: solid, window, slot, door (door = frame and a leaf on its hinge). Where a solid wall was left in the same spot as a door,
  // window or slot, the solid one is dropped: otherwise it would hide the opening and block the way
  this.walls=(st.walls||[]).filter(q=>(q.type&&q.type!='solid')||!(st.walls||[]).some(o=>o.type&&o.type!='solid'&&Math.hypot(o.x-q.x,o.y-q.y)<.2&&Math.abs(Math.sin(((o.rot||0)-(q.rot||0))*Math.PI/180))<.2));
  this.walls.forEach(q=>{const r=(q.rot||0)*Math.PI/180,u=[Math.cos(r),Math.sin(r)];
   if(q.type=='door'){this.addDoor(A.door,q,r,u,P);return;}
   const o=(A[q.type]||A.wall).clone();o.position.copy(v3(q.x,q.y));o.rotation.y=r;o.scale.x=P;S.add(o);o.traverse(m=>{if(m.isMesh)this.addHit(m,{k:'wall'});});});
  // the mark on the floor for a toes or heels start
  const mk=this.opt.mark;if(mk&&(mk.k=='t'||mk.k=='h')){const m=new THREE.Mesh(new THREE.PlaneGeometry(0.6,0.05),new THREE.MeshBasicMaterial({color:'#ffffff'}));
   const g=new THREE.Group();m.rotation.set(-Math.PI/2,0,0);g.add(m);g.rotation.y=-(mk.face||0)*Math.PI/180;g.position.copy(v3(mk.x,mk.y));g.position.y=0.006;S.add(g);}
  // which popper switches on which target
  this.by={};(st.targets||[]).forEach(q=>(q.act||[]).forEach(id=>{if((st.targets||[]).some(z=>z.id==id))this.by[id]=q.id;}));
  // targets: models stand on 2 m posts with the face 2 m up; the post goes down through the floor to set the height
  (st.targets||[]).forEach(q=>this.addTarget(A,q));
  this.startPos();
  this.onResize=()=>this.resize();window.addEventListener('resize',this.onResize);this.resize();
  this.bindInput();
  this.ballGeo=new THREE.SphereGeometry(1,10,8);this.ballMat=new THREE.MeshBasicMaterial({color:'#ffcf4a'});}
 addHit(m,info){m.userData.hit=info;this.hit.push(m);}
 addTarget(A,q){const S=this.scene,ty=q.type;
  const pick={classic:['classic',1],mini:['mini',1],ns:['hostage_stand',1],popper:['mini_popper',1],supermini:['super_mini_popper',1],plate:['popper',250/300],stop:['mini_popper',1]}[ty]||['classic',1];
  const o=A[pick[0]].clone(true),sc=pick[1];o.scale.multiplyScalar(sc);
  const holder=new THREE.Group();holder.add(o);holder.position.copy(v3(q.x,q.y));holder.rotation.y=Math.PI+(q.rot||0)*Math.PI/180;S.add(holder);
  const inst={q:q,o:o,zones:{},flash:0};this.inst.push(inst);
  // face height: the middle of the target at faceH (the Blender export uses the same heights)
  holder.updateMatrixWorld(true);const fb=new THREE.Box3();o.traverse(m=>{if(m.isMesh){const r=roleOf(m);if(r!='post'&&r!='label')fb.expandByObject(m);}});
  const H=faceH(q),half=(fb.max.y-fb.min.y)/2;o.position.y=H-(fb.min.y+fb.max.y)/2;
  o.traverse(m=>{if(!m.isMesh)return;const r=roleOf(m);m.material=m.material.clone();
   if(r=='label'){m.raycast=()=>{};return;}
   if(r=='zoneA'||r=='zoneC'||r=='zoneD'){const z=r.slice(4);(inst.zones[z]=inst.zones[z]||[]).push(m);this.addHit(m,{k:'zone',inst:inst,z:z});}
   else if(r=='disc'){(inst.zones.S=inst.zones.S||[]).push(m);this.addHit(m,{k:'steel',inst:inst,z:'S'});}
   else if(r=='hostage'){(inst.zones.H=inst.zones.H||[]).push(m);this.addHit(m,{k:'ns',inst:inst,z:'H'});}
   else this.addHit(m,{k:'solid'});});
  if(ty=='stop')this.stopFace(inst,holder,H);
  if(this.by[q.id])this.addLamps(inst,holder,ty,H-half);
  if(q.host&&(ty=='classic'||ty=='mini')){const h=A.hostage.clone(true),p=q.hp||'b',k=ty=='mini'?2/3:1,off={b:[0,-.192],l:[.115,-.146],r:[-.115,-.146]}[p]||[0,-.192];
   h.scale.multiplyScalar(k);h.updateMatrixWorld(true);const hb=new THREE.Box3().setFromObject(h);
   h.position.set(off[0]*k,H+off[1]*k-(hb.min.y+hb.max.y)/2,-0.020);holder.add(h);const hi={q:q,o:h,zones:{},flash:0,of:inst};this.inst.push(hi);
   h.traverse(m=>{if(m.isMesh){m.material=m.material.clone();(hi.zones.H=hi.zones.H||[]).push(m);this.addHit(m,{k:'ns',inst:hi,z:'H'});}});}}
 // the stop plate: a red disc with STOP on it
 stopFace(inst,holder,H){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#e0183c';g.beginPath();g.arc(128,128,128,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=12;g.beginPath();g.arc(128,128,112,0,7);g.stroke();
  g.fillStyle='#fff';g.font='900 78px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('STOP',128,134);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  const m=new THREE.Mesh(new THREE.CircleGeometry(0.1,40),new THREE.MeshStandardMaterial({map:t,roughness:.7}));m.rotation.y=Math.PI;m.position.set(0,H,-0.006);m.raycast=()=>{};holder.add(m);(inst.zones.S=inst.zones.S||[]).push(m);}
 // one lamp on each upright, just under the target
 addLamps(inst,holder,ty,y0){const xs={classic:[-.161,.160],ns:[-.161,.160],mini:[-.115,.114]}[ty]||[0],L=inst.lamp={st:'red',m:[],g:[]};
  if(!this.glow){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.3,'rgba(255,255,255,.4)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);this.glow=new THREE.CanvasTexture(c);}
  xs.forEach(x=>{const b=new THREE.Mesh(new THREE.BoxGeometry(.058,.08,.05),new THREE.MeshBasicMaterial({toneMapped:false}));b.position.set(x,y0-.06,.02);b.raycast=()=>{};holder.add(b);L.m.push(b);
   const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.55}));s.scale.set(.2,.2,1);s.position.set(x,y0-.06,-.03);s.raycast=()=>{};holder.add(s);L.g.push(s);});
  this.setLamp(inst,'red');}
 setLamp(i,st){const L=i.lamp;L.st=st;L.m.forEach(m=>m.material.color.set(LAMP[st]));L.g.forEach(m=>m.material.color.set(LAMP[st]));}
 resetLamps(){(this.inst||[]).forEach(i=>{if(i.lamp){i.lamp.no=0;this.setLamp(i,'red');}});}
 // a popper is hit: whatever it's linked to goes green
 wake(q){(q.act||[]).forEach(id=>this.inst.forEach(i=>{if(i.q.id==id&&i.lamp&&i.lamp.st=='red')this.setLamp(i,'green');}));}
 updateLamps(now){(this.inst||[]).forEach(i=>{const L=i.lamp;if(!L)return;
  // a hit while it's off: the lamps blink
  const no=L.no&&now-L.no<360;L.m.forEach(m=>{m.visible=!(no&&Math.floor((now-L.no)/60)%2==0);});L.g.forEach(m=>{m.visible=L.m[0].visible;m.scale.setScalar(L.st=='green'?.24:.2);});});}
 addDoor(D,q,r,u,P){const o=D.clone(true),d=this.doorSet(q),S=this.scene;o.position.copy(v3(q.x,q.y));o.rotation.y=r;o.scale.x=P*(d.h?1:-1);S.add(o);
  let leaf=null;o.traverse(m=>{if(roleOf(m)=='leaf'&&!leaf&&m.userData.role=='leaf')leaf=m;});
  const piv=leaf?leaf.position.x:0.337,nL=[-u[1],u[0]],sg=d.h?1:-1,hinge=[q.x+u[0]*piv*P*sg,q.y+u[1]*piv*P*sg],closed=[-u[0]*sg,-u[1]*sg],swing=d.w==1?nL:[-nL[0],-nL[1]];
  const door={q:q,o:o,leaf:leaf,hinge:hinge,dir:closed,swing:swing,L:0.743*P,ang:d.st=='closed'?0:AJAR,tgt:null,tsign:d.w==1?-1:1,handle:null};
  o.traverse(m=>{if(!m.isMesh)return;const isHandle=m.material&&/ShadeCloth/i.test(m.material.name)&&roleOf(m)=='leaf';
   if(isHandle){door.handle=m;m.material=new THREE.MeshStandardMaterial({color:'#b8893a',metalness:0.75,roughness:0.32});}
   else if(roleOf(m)=='leaf'){m.material=m.material.clone();m.material.color.set('#f2f0ea');if(m.material.map)m.material.map=null;m.material.needsUpdate=true;}
   this.addHit(m,{k:'wall',door:door});});
  door.lastCreak=0;
  this.doors.push(door);this.setDoor(door);}
 doorSet(q){const r=(q.rot||0)*Math.PI/180,ux=Math.cos(r),uy=Math.sin(r),def=Math.abs(ux)>1e-6?(ux>0?1:-1):(uy>0?-1:1);return {st:q.ds=='closed'?'closed':'ajar',h:q.dh?1:0,w:(q.dw==1||q.dw==-1)?q.dw:def};}
 setDoor(d){if(d.leaf)d.leaf.rotation.y=d.tsign*d.ang;}
 leafTip(d,a){const c=Math.cos(a),s=Math.sin(a);return [d.hinge[0]+d.L*(c*d.dir[0]+s*d.swing[0]),d.hinge[1]+d.L*(c*d.dir[1]+s*d.swing[1])];}
 // start anywhere: READY and Again keep the spot you're standing on
 toStart(){if(this.opt.mark&&this.opt.mark.k=='a'&&this.B)return;this.startPos();}
 startPos(){const o=this.opt,f=o.feet;let p=f?this.clampZ(f.slice()):null;
  if(!p){const z=this.zones[0];p=z.reduce((s,q)=>[s[0]+q[0]/z.length,s[1]+q[1]/z.length],[0,0]);p=this.clampZ(p);}
  this.B=p;this.lean=[0,0];this.eyeH=SET.eye;this.hold=null;this.yaw=-(o.face||0)*Math.PI/180;this.pitch=-0.08;}
 restart(){this.cancelRun();this.run.st=0;this.setRunB();this.clockEl.style.display='none';this.say('');this.resEl.style.display='none';this.bigEl.style.display='none';this.startPos();this.resetScore();this.doors.forEach(d=>{d.ang=this.doorSet(d.q).st=='closed'?0:AJAR;d.tgt=null;this.setDoor(d);});
  this.balls.forEach(b=>this.scene.remove(b.m));this.balls=[];this.tip('Back to the start.');}
 inZones(p){return this.zones.some(z=>inPoly(p,z));}
 clampZ(p){if(this.inZones(p))return p;let best=p,bd=1e9;this.zones.forEach(z=>{for(let i=0;i<z.length;i++){const q=nearOn(p,z[i],z[(i+1)%z.length]),d=dist(q,p);if(d<bd){bd=d;best=q;}}});
  // nudge just inside so the next step starts inside
  const c=this.zones.find(z=>z.some((q,i)=>dist(nearOn(best,q,z[(i+1)%z.length]),best)<1e-6))||this.zones[0];const cc=c.reduce((s,q)=>[s[0]+q[0]/c.length,s[1]+q[1]/c.length],[0,0]),dd=dist(cc,best)||1;
  return [best[0]+(cc[0]-best[0])/dd*1e-3,best[1]+(cc[1]-best[1])/dd*1e-3];}
 resize(){const w=this.root.clientWidth,h=this.root.clientHeight;this.W=w;this.H=h;this.renderer.setSize(w,h,false);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();}

 // ---------- input: left thumb moves, right thumb aims, a short tap fires ----------
 bindInput(){const cv=this.cv;this.ptr={};this.keys={};this.stick=[0,0];this.lastCentre=0;this.pendFire=0;this.onT=0;
  cv.addEventListener('pointerdown',e=>{e.preventDefault();ac();try{cv.setPointerCapture(e.pointerId);}catch(x){}
   const left=e.clientX<this.W/2,kind=e.pointerType=='mouse'?'aim':((left!==!!SET.left)?'move':'aim');
   this.ptr[e.pointerId]={kind:kind,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,t0:performance.now(),moved:false,ring:e.pointerType!='mouse'&&this.inRing(e.clientX,e.clientY),yaw:this.yaw,pitch:this.pitch,zt:this.zoomT,hold:this.hold};
   if(this.startPinch(e.pointerId))return;if(this.zhAt&&performance.now()-this.zhAt>3000)this.hideHint();
   if(kind=='move'){const z=this.stickEl.style,w=120/SET.walk;z.left=e.clientX+'px';z.top=e.clientY+'px';z.width=z.height=w+'px';z.margin=(-w/2)+'px 0 0 '+(-w/2)+'px';}});
  cv.addEventListener('pointermove',e=>{const p=this.ptr[e.pointerId];if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
   if(Math.hypot(p.x-p.x0,p.y-p.y0)>10)p.moved=true;
   if(p.kind=='pinch'){this.movePinch();return;}
   if(p.kind=='aim'&&p.moved){const k=0.0032*SET.aim/this.zoom;this.yaw-=dx*k;this.pitch=Math.max(-1.35,Math.min(1.35,this.pitch-dy*k));}
   if(p.kind=='move'&&p.moved){const R=55/SET.walk;let sx=(p.x-p.x0)/R,sy=(p.y-p.y0)/R;const m=Math.hypot(sx,sy);if(m>1){sx/=m;sy/=m;}this.stick=[sx,sy];this.stickEl.style.display='block';
    this.stickEl.firstChild.style.transform=`translate(${sx*38/SET.walk}px,${sy*38/SET.walk}px)`;}});
  const up=e=>{const p=this.ptr[e.pointerId];if(!p)return;delete this.ptr[e.pointerId];if(p.kind=='pinch'){this.endPinch(p,e,true);return;}
   if(p.kind=='move'){this.stick=[0,0];this.stickEl.style.display='none';}
   if(!p.moved&&performance.now()-p.t0<300)this.tap(e.clientX,e.clientY);
   else if(p.kind=='aim'&&p.moved&&SET.rel&&this.onT&&performance.now()-this.onT>=SET.hold&&this.aimHit())this.fire();};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',e=>{const p=this.ptr[e.pointerId];delete this.ptr[e.pointerId];if(p&&p.kind=='pinch'){this.endPinch(p,e,false);return;}if(p&&p.kind=='move'){this.stick=[0,0];this.stickEl.style.display='none';}});
  this.onKey=e=>{const k=e.key.toLowerCase();if(e.type=='keydown'&&(k==' '||k=='enter')){this.fire();e.preventDefault();}if(k=='escape'&&e.type=='keydown')this.close();this.keys[k]=e.type=='keydown';};
  window.addEventListener('keydown',this.onKey);window.addEventListener('keyup',this.onKey);}
 inRing(x,y){return Math.hypot(x-this.W/2,y-this.H/2)<=RING+22;}
 // the second finger has landed: if both started in the ring at about the same time it's a zoom, not a move or an aim
 startPinch(id){if(this.pinch)return false;const b=this.ptr[id];if(!b.ring)return false;
  const k=Object.keys(this.ptr).find(i=>i!=id&&this.ptr[i].ring&&this.ptr[i].kind!='pinch'&&(!this.ptr[i].moved||b.t0-this.ptr[i].t0<400));if(k===undefined)return false;const a=this.ptr[k];
  if(a.kind=='move'){this.stick=[0,0];this.stickEl.style.display='none';}else{this.yaw=a.yaw;this.pitch=a.pitch;}   // undo what the first finger did before the second landed
  this.zoomT=a.zt;if(a.hold)this.hold=a.hold;a.kind=b.kind='pinch';this.hideHint();this.pinch={a:a,b:b,d0:Math.hypot(a.x-b.x,a.y-b.y),z0:a.zt,far:0};this.zr.classList.add('on');return true;}
 movePinch(){const q=this.pinch;if(!q||q.off)return;const d=Math.hypot(q.a.x-q.b.x,q.a.y-q.b.y)-q.d0;q.far=Math.max(q.far,Math.abs(d));if(d>40&&!SET.zoomed){SET.zoomed=true;saveSet();}this.zoomT=Math.max(1,Math.min(ZMAX,q.z0*Math.exp(d/ZPX)));}
 // the first finger up ends the zoom and it stays where it is; two quick taps that never spread still count as taps
 endPinch(p,e,up){const q=this.pinch;if(q){q.off=true;if(up&&q.far<12&&!p.moved&&performance.now()-p.t0<300)this.tap(e.clientX,e.clientY);}
  if(!Object.keys(this.ptr).some(i=>this.ptr[i].kind=='pinch')){this.pinch=null;this.zr.classList.remove('on');}}
 // shows the zoom gesture on the ring: on opening until they've used it once on this phone, and from Show me in the settings.
 // It goes after about 9 seconds, as soon as they zoom, or when a run starts; other touches can't clear it in the first 3 seconds
 zoomHint(){const z=this.zh;clearTimeout(this.zhT);z.innerHTML='<svg viewBox="-130 -130 260 260"><path class="l" d="M-30 25L-52 44M-52 44l3-11M-52 44l11-1M30-25L52-44M52-44l-3 11M52-44l-11 1"/><circle class="f fa" r="17"/><circle class="f fb" r="17"/></svg><p>Spread two fingers on the ring to zoom in<small>Moving puts it back to normal</small></p>';
  this.zhAt=performance.now();z.classList.add('show');this.zr.classList.add('on');this.zhT=setTimeout(()=>this.hideHint(),9000);}
 hideHint(){if(!this.zhAt)return;this.zhAt=0;clearTimeout(this.zhT);this.zh.classList.remove('show');if(!this.pinch)this.zr.classList.remove('on');this.zhT=setTimeout(()=>{this.zh.innerHTML='';},400);}
 setZoom(z){this.zoom=z;this.cam.fov=2*Math.atan(TAN0/z)*180/Math.PI;this.cam.updateProjectionMatrix();}
 tap(x,y){const d=this.doorAt(x,y);if(d){this.tapDoor(d);return;}
  if(Math.hypot(x-this.W/2,y-this.H/2)<55){const t=performance.now();
   if(this.pendFire&&t-this.lastCentre<320){clearTimeout(this.pendFire);this.pendFire=0;SET.style=(SET.style+1)%STYLES.length;saveSet();this.drawReticle();this.tip(STYLES[SET.style]);return;}
   this.lastCentre=t;this.pendFire=setTimeout(()=>{this.pendFire=0;this.fire();},300);return;}
  this.fire();}
 doorAt(x,y){const near=this.doors.filter(d=>d.ang<0.05&&dist(this.B,d.hinge)<REACH+0.5);if(!near.length)return null;
  const rc=new THREE.Raycaster(),ndc=new THREE.Vector2(x/this.W*2-1,-(y/this.H)*2+1);rc.setFromCamera(ndc,this.cam);
  for(const d of near){const ms=[];d.leaf&&d.leaf.traverse(m=>{if(m.isMesh)ms.push(m);});const h=rc.intersectObjects(ms,false)[0];if(h&&h.distance<REACH+0.6)return d;
   if(d.handle){const p=new THREE.Box3().setFromObject(d.handle).getCenter(new THREE.Vector3()).project(this.cam);const sx=(p.x+1)/2*this.W,sy=(1-p.y)/2*this.H;if(p.z<1&&Math.hypot(sx-x,sy-y)<60)return d;}}
  return null;}
 tapDoor(d){if(d.ang<0.05&&d.tgt==null){d.tgt=TAP_OPEN;d.startAt=performance.now()+420;door('handle');door('creak',0.42);d.lastCreak=performance.now()+420;}}

 // ---------- each frame ----------
 loop(){this.last=performance.now();const step=()=>{if(!this.renderer)return;const t=performance.now(),dt=Math.min(0.05,(t-this.last)/1000);this.last=t;this.update(dt,t);this.renderer.render(this.scene,this.cam);this.raf=requestAnimationFrame(step);};this.raf=requestAnimationFrame(step);}
 update(dt,now){// move (stick or WASD), relative to where you're facing
  if((this.stick[0]||this.stick[1]||this.keys.w||this.keys.a||this.keys.s||this.keys.d||this.keys.arrowup||this.keys.arrowdown)&&!this.pinch)this.zoomT=1;   // moving puts the zoom back
  if(this.zoom!=this.zoomT){const z=this.zoom+(this.zoomT-this.zoom)*Math.min(1,dt*16);this.setZoom(Math.abs(z-this.zoomT)<0.003?this.zoomT:z);}
  let sx=this.stick[0],sy=this.stick[1];const K=this.keys,held=this.run.st==1||this.run.st==2;if(held){sx=sy=0;}if(!held){if(K.w||K.arrowup)sy=-1;if(K.s||K.arrowdown)sy=1;if(K.a)sx=-1;if(K.d)sx=1;}if(K.arrowleft)this.yaw+=dt*1.8*SET.aim;if(K.arrowright)this.yaw-=dt*1.8*SET.aim;
  const mag=Math.min(1,Math.hypot(sx,sy)),fw=[-Math.sin(this.yaw),Math.cos(this.yaw)],rt=[Math.cos(this.yaw),Math.sin(this.yaw)];
  const mv=[(rt[0]*sx-fw[0]*sy)*RUN*dt,(rt[1]*sx-fw[1]*sy)*RUN*dt];let want=[this.B[0]+mv[0],this.B[1]+mv[1]],leanT=[0,0],eyeT=SET.eye;
  if(mag>0.02){this.hold=null;let nb=this.wallStop(this.B,this.clampZ(want));const off=[want[0]-nb[0],want[1]-nb[1]],ol=Math.hypot(off[0],off[1]);
   if(ol>1e-5){const dir=[mv[0],mv[1]],dl=Math.hypot(dir[0],dir[1])||1;leanT=[dir[0]/dl*LEAN*mag,dir[1]/dl*LEAN*mag];
    const gp=this.gapAhead(this.B,[dir[0]/dl,dir[1]/dl]);if(gp){eyeT+=(gp.mid-SET.eye)*mag*gp.k;
     const st=Math.max(0,Math.min(1,(gp.dot-.5)/.2));nb=[nb[0]+(this.B[0]-nb[0])*st,nb[1]+(this.B[1]-nb[1])*st];if(mag*gp.k>.15)this.hold=[leanT,eyeT];}}   // you stay put while you aim up to about 45 degrees either way; push further sideways to slide along
   nb=this.doorBlock(this.B,nb);const st=dist(nb,this.B);this.B=nb;this.stepAcc=(this.stepAcc||0)+st;if(this.stepAcc>0.85){this.stepAcc=0;play('step');}}
  else if(this.hold){leanT=this.hold[0];eyeT=this.hold[1];}   // let go while ducked and you stay down there, so you can zoom and aim; the next move lets you up
  const kl=Math.min(1,dt*7);this.lean=[this.lean[0]+(leanT[0]-this.lean[0])*kl,this.lean[1]+(leanT[1]-this.lean[1])*kl];
  if(this.eyeH==null)this.eyeH=SET.eye;this.eyeH+=(eyeT-this.eyeH)*kl;
  const eye=this.leanStop(this.B,[this.B[0]+this.lean[0],this.B[1]+this.lean[1]]);
  this.cam.position.set(eye[0],this.eyeH,-eye[1]);this.cam.rotation.set(this.pitch,this.yaw,0);this.cam.updateMatrixWorld();
  // doors opening after a tap
  this.doors.forEach(d=>{if(d.tgt!=null&&now>=(d.startAt||0)){d.ang=Math.min(d.tgt,d.ang+dt*2.5);if(d.ang>=d.tgt-1e-3)d.tgt=null;this.setDoor(d);}});
  this.updatePrompt();
  // release to fire: how long the crosshair has sat on a target
  if(SET.rel){const h=this.aimHit();if(h){if(!this.onT)this.onT=now;}else this.onT=0;}
  this.updateBalls(dt);this.updateFlash(now);this.updateLamps(now);
  if(this.run.st==3){const t=(now-this.run.t0)/1000;this.clockEl.textContent=t.toFixed(2);if(now-(this.run.lastShot||this.run.t0)>SET.quiet*1000)this.endRun('Auto stop: no shots for '+SET.quiet+' s');}}
 // the window or slot wall you're pushing into: square on up to about 60 degrees off it counts in full, so turning to aim doesn't pop you up
 gapAhead(B,dir){let best=null;this.walls.forEach(q=>{const g=GAP[q.type];if(!g)return;const r=(q.rot||0)*Math.PI/180,u=[Math.cos(r),Math.sin(r)],rx=B[0]-q.x,ry=B[1]-q.y,al=rx*u[0]+ry*u[1],d=-rx*u[1]+ry*u[0],ad=Math.abs(d);
   if(Math.abs(al)>this.panel/2+.05||ad>DUCK_R||(best&&ad>=best.d))return;const sg=d>0?-1:1,dot=sg*(-dir[0]*u[1]+dir[1]*u[0]);if(dot<=.2)return;
   const foot=[q.x+u[0]*al,q.y+u[1]*al],near=[B[0]+(foot[0]-B[0])*.97,B[1]+(foot[1]-B[1])*.97];if(ad>.02&&this.blockSegs().some(s=>this.segT(B,near,s[0],s[1])!==null))return;   // another wall is in front of it
   best={d:ad,dot:dot,k:Math.min(1,(dot-.2)/.3),mid:(g[0]+g[1])/2};});return best;}
 // walls inside the red area stop you NOSE short of them and you slide along. Where the red line itself runs closer than that, the line wins
 wallStop(from,to){const segs=this.blockSegs();let p=to;
  for(let n=0;n<3;n++){let hit=false;for(const s of segs){const a=s[0],b=s[1],q=nearOn(p,a,b),d=dist(q,p),cross=this.segT(from,p,a,b)!==null;if(!cross&&d>=NOSE)continue;
    const df=dist(nearOn(from,a,b),from);if(!cross&&df<NOSE&&d>=df-1e-6)continue;   // already that close and not getting closer
    const L=dist(a,b)||1,nx=-(b[1]-a[1])/L,ny=(b[0]-a[0])/L,sd=((from[0]-a[0])*nx+(from[1]-a[1])*ny)>=0?1:-1,al=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/L,gap=Math.min(NOSE,Math.max(df,.02));
    if(cross||(al>=0&&al<=L))p=[a[0]+(b[0]-a[0])/L*al+nx*sd*gap,a[1]+(b[1]-a[1])/L*al+ny*sd*gap];else{const k=gap/(d||1);p=[q[0]+(p[0]-q[0])*k,q[1]+(p[1]-q[1])*k];}hit=true;}
   if(!hit)break;}
  if(p!==to){p=this.clampZ(p);if(segs.some(s=>this.segT(from,p,s[0],s[1])!==null))return from;}return p;}
 // walls and door frames stop a lean; the eye stays 0.1 m short of them
 leanStop(a,b){if(dist(a,b)<1e-4)return b;const segs=this.blockSegs();let t=1;segs.forEach(s=>{const h=this.segT(a,b,s[0],s[1]);if(h!==null)t=Math.min(t,h);});
  if(t<1){const L=dist(a,b),tt=Math.max(0,t-0.1/L);return [a[0]+(b[0]-a[0])*tt,a[1]+(b[1]-a[1])*tt];}return b;}
 segT(p,q,a,b){const rx=q[0]-p[0],ry=q[1]-p[1],sx=b[0]-a[0],sy=b[1]-a[1],den=rx*sy-ry*sx;if(Math.abs(den)<1e-12)return null;const t=((a[0]-p[0])*sy-(a[1]-p[1])*sx)/den,u=((a[0]-p[0])*ry-(a[1]-p[1])*rx)/den;return t>=0&&t<=1&&u>=0&&u<=1?t:null;}
 blockSegs(){if(this._bs)return this._bs;const P=this.panel,out=[];this.walls.forEach(q=>{const r=(q.rot||0)*Math.PI/180,u=[Math.cos(r),Math.sin(r)],h=P/2,a=[q.x-u[0]*h,q.y-u[1]*h],b=[q.x+u[0]*h,q.y+u[1]*h];
  if(q.type=='door'){const st=h-Math.min(.4,P*.4);out.push([a,[a[0]+u[0]*st,a[1]+u[1]*st]],[[b[0]-u[0]*st,b[1]-u[1]*st],b]);}else out.push([a,b]);});return this._bs=out;}
 // a closed door stops you; an open or ajar one swings further as you walk into it (it only swings one way)
 doorBlock(from,to){for(const d of this.doors){const tip=this.leafTip(d,d.ang),near=nearOn(to,d.hinge,tip);if(dist(near,to)>=BODY_R)continue;
   const lnx=-Math.sin(d.ang)*d.dir[0]+Math.cos(d.ang)*d.swing[0],lny=-Math.sin(d.ang)*d.dir[1]+Math.cos(d.ang)*d.swing[1],side=(to[0]-d.hinge[0])*lnx+(to[1]-d.hinge[1])*lny;
   if(side>=0||d.ang<0.05)return from;
   let a=d.ang;while(a<FULL){a+=0.02;const t2=this.leafTip(d,a);if(dist(nearOn(to,d.hinge,t2),to)>=BODY_R)break;}
   if(a>=FULL)return from;const now=performance.now();if(a-d.ang>0.004&&now-d.lastCreak>700){door('creak');d.lastCreak=now;}d.ang=a;d.tgt=null;this.setDoor(d);}
  return to;}
 updatePrompt(){let best=null,bd=REACH;this.doors.forEach(d=>{if(d.ang>=0.05||d.tgt!=null||!d.handle)return;const c=new THREE.Box3().setFromObject(d.handle).getCenter(new THREE.Vector3()),dd=Math.hypot(c.x-this.B[0],-c.z-this.B[1]);if(dd<bd){bd=dd;best=[d,c,dd];}});
  if(!best){this.prompt.style.display='none';this.promptDoor=null;return;}const p=best[1].clone().project(this.cam);
  // the handle can be out of view when you stand right at the door: the tag then sits at the screen edge nearest it
  if(p.z>1){if(best[2]>0.8){this.prompt.style.display='none';this.promptDoor=null;return;}p.x=-p.x;p.y=-p.y;}const x=Math.max(.2,Math.min(.8,(p.x+1)/2)),y=Math.max(.2,Math.min(.85,(1-p.y)/2));
  this.prompt.style.left=(x*this.W)+'px';this.prompt.style.top=(y*this.H)+'px';this.prompt.style.display='block';this.promptDoor=best[0];}
 aimHit(){const rc=this.rc||(this.rc=new THREE.Raycaster());rc.set(this.cam.getWorldPosition(new THREE.Vector3()),this.cam.getWorldDirection(new THREE.Vector3()));rc.far=40;
  const h=rc.intersectObjects(this.hit,false)[0];return h&&(h.object.userData.hit.k!='wall'&&h.object.userData.hit.k!='solid')?h:null;}

 // ---------- shots: 380 fps. The ball leaves on the dot's line and drops away from it (drag, gravity, fading hop-up lift); or dead straight ----------
 // drop below the dot on a level shot: about 1 cm at 10 m, 4 cm at 15 m, 12 cm at 20 m. DROP scales all of it: 1.2 = 20% more than 1
 fire(){if(!this.renderer)return;if(this.run.st==1||this.run.st==2){this.tip('Wait for the beep');return;}
  const timed=this.run.st==3;if(timed){const t=performance.now();this.run.shots.push((t-this.run.t0)/1000);this.run.lastShot=t;}play('shot');const cam=this.cam,E=cam.getWorldPosition(new THREE.Vector3()),D=cam.getWorldDirection(new THREE.Vector3());
  const S0=E.clone().addScaledVector(D,0.03),vel=D.clone().multiplyScalar(V0);
  const m=new THREE.Mesh(this.ballGeo,this.ballMat);m.position.copy(S0);m.visible=false;this.scene.add(m);this.balls.push({m:m,p:S0.clone(),v:vel,t:0,st:'fly',run:timed?this.run.id:0});this.score.shots++;this.drawHud();}
 accel(v,t,out){const s=v.length();const g=SET.real?G*DROP:G;out.copy(v).multiplyScalar(-KD*s);out.y-=g;
  if(SET.real&&s>1){const lift=g*HOP*Math.pow(s/V0,HOP_P)*Math.exp(-t/SPIN_T),vh=v.clone().divideScalar(s),n=new THREE.Vector3(0,1,0).addScaledVector(vh,-vh.y);out.addScaledVector(n,lift);}return out;}
 updateBalls(dt){const rc=this.rc2||(this.rc2=new THREE.Raycaster()),a=new THREE.Vector3(),N=4;
  for(let i=this.balls.length-1;i>=0;i--){const b=this.balls[i];b.t+=dt;
   for(let k=0;k<N;k++){const h=dt/N,prev=b.p.clone();
    if(b.st=='fly'){if(SET.real||b.drop)this.accel(b.v,b.t,a);else a.set(0,0,0);b.v.addScaledVector(a,h);}else if(b.st=='drop'){b.v.y-=G*h;}else break;
    b.p.addScaledVector(b.v,h);
    if(b.st=='fly'){const seg=b.p.clone().sub(prev),L=seg.length();if(L>1e-6){rc.set(prev,seg.divideScalar(L));rc.far=L+BALL_R;const hh=rc.intersectObjects(this.hit,false)[0];if(hh){this.onHit(b,hh);break;}}}
    if(b.p.y<=BALL_R){b.p.y=BALL_R;b.st='rest';b.v.set(0,0,0);}}
   // keep the ball visible far away: grow it with distance
   const d=b.p.distanceTo(this.cam.position);b.m.visible=true;b.m.position.copy(b.p);b.m.scale.setScalar(Math.max(0.006,d*0.0045/this.zoom));
   if((b.st=='rest'&&(b.rest=(b.rest||0)+dt)>1.2)||b.t>6||b.p.y<-1){this.scene.remove(b.m);this.balls.splice(i,1);}}}
 onHit(b,h){const info=h.object.userData.hit;b.p.copy(h.point).addScaledVector(h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):new THREE.Vector3(),0.004);
  b.st='drop';b.v.multiplyScalar(-0.06);
  if(info.k=='zone'||info.k=='steel'||info.k=='ns'){const z=info.z,s=this.score,I=info.inst,L=(I.of||I).lamp,live=b.run&&b.run==this.run.id&&this.run.st==3;
   if(L&&L.st!='green'){L.no=performance.now();return;}   // not switched on yet: the hit doesn't count
   if(I.q.type=='stop'){this.flash(I,z);if(SET.ping)play('ping');if(live){this.run.stopT=(performance.now()-this.run.t0)/1000;this.endRun('Stop plate');}return;}
   if(z=='S')this.wake(I.q);
   if(z=='A')s.A++;else if(z=='C')s.C++;else if(z=='D')s.D++;else if(z=='S')s.S++;else s.H++;
   this.flash(info.inst,z);this.drawHud();if(SET.ping)play('ping');
   if(live)this.run.hits.push({id:info.inst.q.id,z:z,t:(performance.now()-this.run.t0)/1000});}}
 flash(inst,z){inst.flash={z:z,t:performance.now()};}
 updateFlash(now){this.inst.forEach(i=>{if(!i.flash)return;const k=1-(now-i.flash.t)/450,ms=i.zones[i.flash.z]||[],red=i.flash.z=='H';
   ms.forEach(m=>{if(!m.material.emissive)return;if(k<=0){m.material.emissive.setRGB(0,0,0);}else m.material.emissive.setRGB(k*(red?1:0.9),k*(red?0.05:0.95),k*(red?0.05:0.55));});if(k<=0)i.flash=0;});}

 // ---------- a run, as on the hub app: READY, "Shooter ready", "Standby", a random wait, the beep, then STOP or auto stop ----------
 runBtn(){const s=this.run.st;if(s==0||s==4)this.showBig();else if(s==3)this.endRun();else this.cancelRun();}
 // back to the start, everything reset, and the big READY waiting
 showBig(){this.cancelRun();this.run.st=0;this.setRunB();this.resEl.style.display='none';this.clockEl.style.display='none';this.msgEl.firstChild.textContent='';
  this.toStart();this.resetScore();this.doors.forEach(d=>{d.ang=this.doorSet(d.q).st=='closed'?0:AJAR;d.tgt=null;this.setDoor(d);});this.balls.forEach(b=>this.scene.remove(b.m));this.balls=[];
  if(this.panelEl)this.panelEl.style.display='none';this.bigEl.style.display='flex';}
 // the words pop up big, then settle smaller
 say(t,kind){const sp=this.msgEl.firstChild;sp.classList.remove('pop');sp.textContent=t;if(t){void sp.offsetWidth;sp.classList.add('pop');speak(t,kind);}}
 startRun(){this.hideHint();this.cancelRun();this.resEl.style.display='none';this.toStart();this.resetScore();this.doors.forEach(d=>{d.ang=this.doorSet(d.q).st=='closed'?0:AJAR;d.tgt=null;this.setDoor(d);});
  this.balls.forEach(b=>this.scene.remove(b.m));this.balls=[];const R=this.run={st:1,id:(this.run.id||0)+1,shots:[],hits:[],timers:[]};
  this.setRunB();this.clockEl.style.display='block';this.clockEl.textContent='0.00';this.say('Shooter ready','ready');
  R.timers.push(setTimeout(()=>{if(this.run!==R)return;R.st=2;this.setRunB();this.say('Standby','standby');
   const lo=Math.min(SET.rmin,SET.rmax),hi=Math.max(SET.rmin,SET.rmax),w=(lo+Math.random()*(hi-lo))*1000+700;
   R.timers.push(setTimeout(()=>{if(this.run!==R)return;play('beep');R.st=3;R.t0=performance.now();this.say('');this.setRunB();},w));},1700));}
 cancelRun(){const R=this.run;if(R&&R.timers)R.timers.forEach(clearTimeout);if(R&&R.st>=1&&R.st<=3){this.say('');this.clockEl.style.display='none';}if(R&&R.st!=4)R.st=0;this.setRunB();}
 endRun(why){const R=this.run;if(R.st!=3)return;R.st=4;this.setRunB();const r=this.runScore();this.clockEl.textContent=r.time.toFixed(2);this.showResults(r,why);}
 setRunB(){const s=this.run.st,b=this.runB;if(!b)return;b.className='rb'+(s==3?' stop':(s==1||s==2)?' wait':'');b.textContent=s>=1&&s<=3?'STOP':'READY';}
 // scored like the hub: best 2 hits on paper (A 5, C 3, D 1), steel 5, -10 per missing hit, -10 per no-shoot or hostage hit (max 2 each);
 // the time is the stop plate if there is one and it's hit, otherwise the last shot, hit or miss
 runScore(){const R=this.run,rows=[];let pts=0,miss=0,ns=0;const last=R.stopT||(R.shots.length?R.shots[R.shots.length-1]:0);
  (this.st.targets||[]).forEach(q=>{if(q.type=='stop'){rows.push([q.id,R.stopT?'stop plate hit':'stop plate not hit, so timed to the last shot','']);return;}
   const hs=R.hits.filter(h=>h.id==q.id),zs=hs.filter(h=>h.z!='H').map(h=>h.z),H=Math.min(2,hs.filter(h=>h.z=='H').length);let p=0,m=0,txt;
   if(q.type=='classic'||q.type=='mini'){const v=zs.map(z=>({A:5,C:3,D:1}[z]||0)).sort((a,b)=>b-a).slice(0,2);p=v.reduce((a,b)=>a+b,0);m=Math.max(0,2-v.length);txt=zs.length?zs.join(', '):'no hits';if(H){txt+=', hostage '+H;}}
   else if(q.type=='ns'){p=0;txt=H?H+' hit'+(H>1?'s':''):'not hit';}
   else{p=zs.length?5:0;m=zs.length?0:1;txt=zs.length?'hit':'no hit';}
   const li=this.inst.find(i=>i.q==q&&i.lamp);if(li&&li.lamp.st=='red')txt='never switched on ('+this.by[q.id]+' not hit)';
   pts+=p;miss+=m;ns+=H;rows.push([q.id,txt,p-10*H]);});
  const raw=pts-10*miss-10*ns,total=Math.max(0,raw);return {rows:rows,miss:miss,ns:ns,total:total,raw:raw,time:last,stop:!!R.stopT,hf:last>0?total/last:0,shots:R.shots.length};}
 showResults(r,why){const e=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let h='<div class="hf">'+r.hf.toFixed(4)+'</div><div class="hfl">hit factor'+(why?' &middot; '+e(why):'')+'</div><table>';
  r.rows.forEach(x=>{h+='<tr><td>'+e(x[0])+' <small>'+e(x[1])+'</small></td><td>'+x[2]+'</td></tr>';});
  h+='<tr><td style="color:#ff8a8a">Missing hits <small>'+r.miss+' &times; -10</small></td><td>'+(r.miss?-10*r.miss:0)+'</td></tr>';
  if(r.ns)h+='<tr><td style="color:#ff8a8a">No-shoot hits <small>'+r.ns+' &times; -10</small></td><td>'+(-10*r.ns)+'</td></tr>';
  h+='<tr class="tot"><td>Points</td><td>'+r.total+'</td></tr><tr><td>Time <small>'+(r.stop?'stop plate':'last shot')+', '+r.shots+' shot'+(r.shots==1?'':'s')+'</small></td><td>'+r.time.toFixed(2)+' s</td></tr></table>';
  if(r.raw<0)h+='<div style="font-size:12px;color:#a99bd0;margin-top:4px">Points can’t go below 0.</div>';
  h+='<div class="row"><button data-k="again" class="on">Again</button><button data-k="walk">Walk the stage</button></div>';this.resEl.innerHTML=h;this.resEl.style.display='block';}

 // ---------- screen bits ----------
 resetScore(){this.score={shots:0,A:0,C:0,D:0,S:0,H:0};this.zoomT=1;this.hold=null;this.resetLamps();this.drawHud();}
 drawHud(){const s=this.score,pts=s.A*5+s.C*3+s.D+s.S*5-s.H*10;
  this.hudEl.innerHTML=`<b>${pts}</b> points &middot; ${s.shots} shot${s.shots==1?'':'s'}<br>A ${s.A} &middot; C ${s.C} &middot; D ${s.D} &middot; steel ${s.S}${s.H?' &middot; <span style="color:#ff6b6b">no-shoot '+s.H+'</span>':''}`;}
 drawReticle(){this.xh.innerHTML=reticleSvg(SET.style,COLS[SET.col][1]);}
 tip(t){const old=this.root.querySelector('.tip');if(old)old.remove();const d=document.createElement('div');d.className='tip';d.textContent=t;this.root.appendChild(d);setTimeout(()=>d.remove(),t.length>30?4500:1500);}
 togglePanel(){const p=this.panelEl;if(p.style.display=='block'){p.style.display='none';return;}this.drawPanel();p.style.display='block';}
 drawPanel(){const p=this.panelEl,on=(b)=>b?' class="on"':'';
  p.innerHTML='<h4>Crosshair</h4><div class="grid">'+STYLES.map((n,i)=>`<button data-s="${i}"${on(SET.style==i)} aria-label="${n}"><svg viewBox="-60 -60 120 120">${reticleSvg(i,COLS[SET.col][1])}</svg></button>`).join('')+'</div>'+
   '<div class="row">'+COLS.map((c,i)=>`<button data-c="${i}"${on(SET.col==i)}>${c[0]}</button>`).join('')+'</div>'+
   (TOUCH?'<h4>Zoom</h4><div class="row"><span style="flex:1">Spread two fingers on the dotted ring. Moving puts it back.</span><button data-k="zoomhint">Show me</button></div>':'')+
   '<h4>Sensitivity</h4>'+(TOUCH?'<div class="row"><span style="width:38px">Walk</span><input type="range" min="50" max="200" step="5" value="'+Math.round(SET.walk*100)+'" data-v="walk" aria-label="Walk sensitivity" style="flex:1"> <span style="width:44px;text-align:right">'+Math.round(SET.walk*100)+'%</span></div>':'')+
   '<div class="row"><span style="width:38px">Aim</span><input type="range" min="25" max="250" step="5" value="'+Math.round(SET.aim*100)+'" data-v="aim" aria-label="Aim sensitivity" style="flex:1"> <span style="width:44px;text-align:right">'+Math.round(SET.aim*100)+'%</span></div>'+
   '<h4>Shot</h4><div class="row"><button data-t="real"'+on(SET.real)+'>Realistic shot '+(SET.real?'on':'off')+'</button></div>'+
   '<div class="row"><button data-t="rel"'+on(SET.rel)+'>Release to fire '+(SET.rel?'on':'off')+'</button></div>'+
   '<div class="row">Hold on target <input type="range" min="10" max="200" step="5" value="'+SET.hold+'" data-h style="flex:1"> <span>'+SET.hold+' ms</span></div>'+
   '<h4>Sound</h4><div class="row"><button data-t="sound"'+on(SET.sound)+'>Sounds '+(SET.sound?'on':'off')+'</button><button data-t="voice"'+on(SET.voice)+'>Spoken commands '+(SET.voice?'on':'off')+'</button><button data-t="ping"'+on(SET.ping)+'>Ping on hits '+(SET.ping?'on':'off')+'</button></div>'+
   '<h4>Run</h4><div class="row">Beep after Standby <input type="number" min="0" max="15" step="0.5" value="'+SET.rmin+'" data-n="rmin" style="width:58px"> to <input type="number" min="0" max="15" step="0.5" value="'+SET.rmax+'" data-n="rmax" style="width:58px"> s</div>'+
   '<div class="row">Auto stop after no shots for <input type="number" min="2" max="60" step="1" value="'+SET.quiet+'" data-n="quiet" style="width:58px"> s</div>'+
   '<h4>Height</h4><div class="row">Eye height <input type="range" min="1.2" max="1.8" step="0.05" value="'+SET.eye+'" data-e style="flex:1"> <span>'+(+SET.eye).toFixed(2)+' m</span></div>'+
   '<h4>Hands</h4><div class="row"><button data-t="left"'+on(SET.left)+'>'+(SET.left?'Left-handed: aim on the left':'Right-handed: aim on the right')+'</button></div>'+
   '<div class="row" style="margin-top:10px"><button data-k="home">Back to the start</button><button data-k="done">Done</button></div>';
  p.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s!=null)SET.style=+b.dataset.s;else if(b.dataset.c!=null)SET.col=+b.dataset.c;else if(b.dataset.t)SET[b.dataset.t]=!SET[b.dataset.t];else if(b.dataset.k=='done'){p.style.display='none';return;}else if(b.dataset.k=='zoomhint'){p.style.display='none';this.zoomHint();return;}else if(b.dataset.k=='home'){p.style.display='none';this.restart();return;}
   saveSet();this.drawReticle();this.drawPanel();};
  const r=p.querySelector('[data-h]');r.oninput=()=>{SET.hold=+r.value;r.nextElementSibling.textContent=SET.hold+' ms';saveSet();};
  p.querySelectorAll('[data-v]').forEach(n=>{n.oninput=()=>{SET[n.dataset.v]=+n.value/100;n.nextElementSibling.textContent=n.value+'%';saveSet();};});
  const ey=p.querySelector('[data-e]');ey.oninput=()=>{SET.eye=+ey.value;ey.nextElementSibling.textContent=SET.eye.toFixed(2)+' m';saveSet();};
  p.querySelectorAll('[data-n]').forEach(n=>{n.onchange=()=>{const v=+n.value;if(!isNaN(v)){SET[n.dataset.n]=Math.max(+n.min,Math.min(+n.max,v));saveSet();}};});}
 close(){clearTimeout(this.zhT);this.zhAt=0;this.cancelRun();try{window.speechSynthesis.cancel();}catch(e){}cancelAnimationFrame(this.raf);window.removeEventListener('resize',this.onResize);window.removeEventListener('keydown',this.onKey);window.removeEventListener('keyup',this.onKey);
  if(this.renderer){this.renderer.dispose();this.renderer=null;}this.root.remove();RUNNING=null;if(this.onClose)this.onClose();}
}

'use strict';
/* Moonlit Tackle — an original tiny fishing odyssey.
   Cast by feel, hook on the flash, reel against the tension,
   fill the journal across three waters. No assets, no network:
   every pixel and sound below is drawn/synthesised in code. */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rnd(){ seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a,b){ return a + rnd() * (b - a); }
function clamp(v,a,b){ return v < a ? a : v > b ? b : v; }
function lerp(a,b,t){ return a + (b - a) * t; }

/* ---------------- data ---------------- */
const RARITY = [
  {name:'Common',   color:'#cbd5e1', stars:1},
  {name:'Uncommon', color:'#6ee7b7', stars:2},
  {name:'Rare',     color:'#7dd3fc', stars:3},
  {name:'Epic',     color:'#c4b5fd', stars:4},
  {name:'Legend',   color:'#fbbf24', stars:5},
];
// name, rarity, minKg, maxKg, baseCoins, body, belly, fin, spots?, waters[]
const SPECIES = [
  ['Minnow Sprite',0,.05,.3,4,'#a5c8e8','#e8f4ff','#5b8fc4',0,[0,1]],
  ['Pond Perch',0,.2,1.2,9,'#7fb069','#e9f5c8','#4c7a3f',1,[0]],
  ['Copper Carp',0,.5,3,14,'#d08a4e','#f6d7ae','#9a5a28',0,[0,1]],
  ['Silver Dace',0,.1,.6,7,'#cfd8e3','#ffffff','#8fa3b8',0,[1,2]],
  ['Mud Catfish',1,1,5,26,'#6b7f8e','#c9d6df','#42566a',1,[0,1]],
  ['Rainbow Trout',1,.4,2.4,34,'#7fc8bc','#fde8e8','#e07a9a',1,[1]],
  ['Lantern Koi',1,.6,3.2,40,'#f2f0e6','#ffffff','#e4572e',1,[0]],
  ['Glass Eel',2,.3,1.6,72,'#bfe9ff','#ffffff','#6ec6e8',0,[2]],
  ['Amber Pike',2,1.5,7,88,'#c99a3c','#f3dfae','#7a5a1e',1,[1]],
  ['Moon Jellyfish',2,.2,1,95,'#e9d5ff','#ffffff','#a78bfa',0,[2]],
  ['Coral Grouper',2,2,9,110,'#e0655a','#ffd9c9','#9c3a34',1,[2]],
  ['Storm Sturgeon',3,5,22,210,'#546a8a','#c7d6ea','#2e425e',1,[1,2]],
  ['Aurora Salmon',3,2,10,240,'#8fd8c9','#ffe9f3','#5aa7d6',1,[1,2]],
  ['Obsidian Ray',3,4,18,280,'#2b2f4a','#8b93b8','#171a2e',1,[2]],
  ['Golden Carp King',4,3,12,650,'#f6c453','#fff3c4','#c98a12',0,[0,1,2]],
  ['Leviathan Pup',4,10,40,900,'#3d7ea6','#cdeffb','#1f4d66',1,[2]],
];
const WATERS = [
  {name:'Willow Pond', sub:'dawn mist · gentle fish', unlock:0,
   sky:['#2b4a7a','#7fb2d9','#f6d8a8'], hill:'#2e4a5e', hill2:'#1d3448', water:['#2e6f8e','#174a66','#0b2f47'], sun:'#ffe9b0', sunY:150},
  {name:'Ember River', sub:'dusk current · strong fighters', unlock:180,
   sky:['#3a2a5e','#b85c6e','#ffb26b'], hill:'#4a3350', hill2:'#2c1f3a', water:['#5e5a8e','#34355e','#1b1c3a'], sun:'#ffb26b', sunY:300},
  {name:'Moonlit Sea', sub:'night tide · legends below', unlock:520,
   sky:['#060d24','#12264d','#274b73'], hill:'#0e1e38', hill2:'#081426', water:['#14456b','#0a2c4a','#051c33'], sun:'#f4f7ff', sunY:110},
];
const BAITS = [
  {name:'Bread Crumb', cost:0,  luck:0,   desc:'free · honest work'},
  {name:'Glow Worm',   cost:6,  luck:.35, desc:'+luck · rare fish notice'},
  {name:'Star Lure',   cost:16, luck:.8,  desc:'++luck · legends stir'},
];
const UPGRADES = [
  {key:'rod',  name:'Rod',  desc:'cast farther, hook window +', max:5, base:60},
  {key:'line', name:'Line', desc:'tension limit +',             max:5, base:55},
  {key:'reel', name:'Reel', desc:'reel-in speed +',             max:5, base:55},
];
const QUESTS = [
  {text:'Catch 5 fish', goal:5, metric:'caught', reward:40},
  {text:'Land a Rare or better', goal:1, metric:'rare', reward:80},
  {text:'Earn 300 coins total', goal:300, metric:'earned', reward:120},
  {text:'Catch 20 fish', goal:20, metric:'caught', reward:200},
  {text:'Land an Epic or better', goal:1, metric:'epic', reward:300},
  {text:'Fill 10 journal pages', goal:10, metric:'species', reward:400},
];

/* ---------------- state ---------------- */
const SAVE_KEY = 'moonlit-tackle-v1';
let S = {
  coins: 30, water: 0, bait: 0,
  up: {rod:0, line:0, reel:0},
  journal: {}, best: {}, caught: 0, earned: 0, rare: 0, epic: 0,
  questIdx: 0, streak: 0, muted: false,
};
try { const raw = localStorage.getItem(SAVE_KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch(e){}
function save(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch(e){} }

// phases: idle, charging, flying, waiting, bite, reeling, caught, shop, journal, help
let phase = 'idle';
let overlay = SHOT === 'journal' ? 'journal' : null; // shop | journal | help
let t = 0, lastTs = 0;
let power = 0, powerDir = 1, aim = -0.72;
let bob = {x:0,y:0,vx:0,vy:0};
let ripples = [], particles = [], shadows = [], birds = [];
let biteAt = 0, biteWindow = 0, hooked = null;
let tension = 0, fishDist = 0, fishStam = 0, fishDir = 1, dirTimer = 0, reelHeld = false;
let catchCard = null, toast = null, flash = 0;
let pointer = {x:0,y:0,down:false};
const PIER_X = 300, WATER_Y = 452;
const ROD_TIP = {x: 392, y: 300};

function toastMsg(text, color){ toast = {text, color: color || '#fde68a', until: t + 2.6}; }
function speciesCount(){ return Object.keys(S.journal).length; }
function quest(){ return QUESTS[S.questIdx] || null; }
function questValue(q){
  if (!q) return 0;
  if (q.metric === 'caught') return S.caught;
  if (q.metric === 'earned') return S.earned;
  if (q.metric === 'rare') return S.rare;
  if (q.metric === 'epic') return S.epic;
  if (q.metric === 'species') return speciesCount();
  return 0;
}
function checkQuest(){
  const q = quest();
  if (q && questValue(q) >= q.goal){
    S.coins += q.reward; S.questIdx++;
    toastMsg('Quest complete: ' + q.text + '  +' + q.reward + ' coins', '#6ee7b7');
    sfx('quest'); save();
  }
}

/* ---------------- audio (procedural) ---------------- */
let AC = null;
function audio(){
  if (!AC){ try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){} }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slideTo, delay){
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || .12, t0);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + .02);
}
function noiseBurst(dur, vol, freq){
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
  const g = ac.createGain(); g.gain.value = vol || .15;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
function sfx(kind){
  if (kind === 'cast'){ noiseBurst(.35, .06, 2400); tone(700, .3, 'sine', .04, 1400); }
  else if (kind === 'splash'){ noiseBurst(.4, .18, 700); tone(220, .25, 'sine', .08, 90); }
  else if (kind === 'bite'){ tone(1180, .12, 'square', .07); tone(1180, .12, 'square', .07, null, .16); }
  else if (kind === 'hook'){ tone(520, .18, 'triangle', .14, 880); noiseBurst(.2, .1, 1200); }
  else if (kind === 'snap'){ noiseBurst(.15, .2, 3200); tone(900, .3, 'sawtooth', .06, 160); }
  else if (kind === 'catch'){ [523,659,784,1046].forEach((f,i)=>tone(f,.28,'triangle',.12,null,i*.11)); }
  else if (kind === 'coin'){ tone(1320,.1,'square',.05); tone(1760,.16,'square',.05,null,.08); }
  else if (kind === 'quest'){ [659,784,988].forEach((f,i)=>tone(f,.3,'sine',.1,null,i*.12)); }
  else if (kind === 'click'){ tone(840,.06,'triangle',.06); }
}

/* ---------------- fishing logic ---------------- */
function pickSpecies(){
  const pool = SPECIES.map((s,i)=>({s,i})).filter(o => o.s[9].includes(S.water));
  const luck = BAITS[S.bait].luck + S.water * .12;
  const weights = pool.map(o => {
    const base = [100, 42, 15, 5, 1.4][o.s[1]];
    return base * Math.pow(1 + luck, o.s[1] * 1.6);
  });
  let sum = weights.reduce((a,b)=>a+b,0), roll = rnd() * sum;
  for (let k = 0; k < pool.length; k++){ roll -= weights[k]; if (roll <= 0) return pool[k].i; }
  return pool[0].i;
}
function makeFish(){
  const i = pickSpecies(), s = SPECIES[i];
  const kg = +(s[2] + Math.pow(rnd(), 1.6) * (s[3] - s[2])).toFixed(2);
  const sizeFrac = (kg - s[2]) / Math.max(.01, s[3] - s[2]);
  const coins = Math.round(s[4] * (0.7 + sizeFrac * 0.9) * (1 + Math.min(S.streak, 10) * .04));
  return {idx:i, name:s[0], rarity:s[1], kg, coins,
          strength: .55 + s[1] * .42 + sizeFrac * .5,
          stamina: 1 + s[1] * .55 + sizeFrac * .8};
}
function startCharge(){
  if (phase !== 'idle' || overlay) return;
  if (BAITS[S.bait].cost > S.coins){ toastMsg('Not enough coins for that bait — switched to Bread Crumb', '#fca5a5'); S.bait = 0; }
  phase = 'charging'; power = 0; powerDir = 1;
}
function releaseCast(){
  if (phase !== 'charging') return;
  S.coins -= BAITS[S.bait].cost; save();
  const speed = 430 + power * (520 + S.up.rod * 45);
  bob = {x: ROD_TIP.x, y: ROD_TIP.y, vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed};
  phase = 'flying'; sfx('cast');
  for (let i = 0; i < 10; i++) particles.push({x:ROD_TIP.x,y:ROD_TIP.y,vx:rr(-40,90),vy:rr(-70,10),life:rr(.3,.7),r:rr(1.5,3.5),c:'#bae6fd'});
}
function landBobber(){
  bob.y = WATER_Y + 6;
  phase = 'waiting';
  biteAt = t + rr(2.2, 6.5) / (1 + BAITS[S.bait].luck * .5);
  sfx('splash');
  for (let i = 0; i < 26; i++) particles.push({x:bob.x,y:WATER_Y,vx:rr(-90,90),vy:rr(-190,-40),life:rr(.35,.8),r:rr(1.5,4),c:'#e0f2fe',grav:520});
  ripples.push({x:bob.x, r:6, a:.8});
  // a curious shadow drifts in
  shadows.push({x: bob.x + rr(140, 320) * (rnd() < .5 ? -1 : 1), y: WATER_Y + rr(50, 150),
                vx: 0, target: bob.x, size: rr(26, 46), hue: rr(0, 360), curious: true});
}
function tryHook(){
  if (phase === 'waiting'){ toastMsg('Too soon — wait for the !', '#fca5a5'); S.streak = 0; phase = 'idle'; shadows = shadows.filter(s=>!s.curious); }
  else if (phase === 'bite'){
    hooked = makeFish();
    phase = 'reeling';
    fishDist = clamp((bob.x - PIER_X) / 9, 26, 92);
    fishStam = hooked.stamina; tension = 18; fishDir = 1; dirTimer = 0;
    sfx('hook'); flash = .25;
    toastMsg('Hooked! Hold to reel — back off when tension spikes', '#bae6fd');
  }
}
function loseFish(why){
  phase = 'idle'; hooked = null; S.streak = 0;
  shadows = shadows.filter(s=>!s.curious);
  toastMsg(why, '#fca5a5'); sfx('snap'); save();
}
function landFish(){
  const f = hooked; hooked = null; phase = 'caught';
  const isNew = !S.journal[f.name];
  const isBest = !S.best[f.name] || f.kg > S.best[f.name];
  S.journal[f.name] = (S.journal[f.name] || 0) + 1;
  if (isBest) S.best[f.name] = f.kg;
  S.coins += f.coins; S.earned += f.coins; S.caught++; S.streak++;
  if (f.rarity >= 2) S.rare++;
  if (f.rarity >= 3) S.epic++;
  catchCard = {...f, isNew, isBest, at: t};
  shadows = shadows.filter(s=>!s.curious);
  sfx('catch'); setTimeout(()=>sfx('coin'), 420);
  for (let i = 0; i < 60; i++) particles.push({x:420,y:330,vx:rr(-230,230),vy:rr(-320,-40),life:rr(.6,1.3),r:rr(2,5),
    c:['#fde68a','#6ee7b7','#7dd3fc','#f9a8d4'][i%4], grav:430});
  save(); checkQuest();
}
function update(dt){
  t += dt;
  if (flash > 0) flash -= dt;
  // ambient shadows
  if (rnd() < dt * .25 && shadows.length < 7)
    shadows.push({x: rr(430, 1240), y: WATER_Y + rr(46, 210), vx: rr(-16,16) || 10, size: rr(20,52), hue: rr(0,360)});
  for (const s of shadows){
    if (s.curious && (phase === 'waiting' || phase === 'bite')){
      s.x += clamp(s.target - s.x, -1, 1) * 42 * dt;
      s.y += Math.sin(t * 2 + s.hue) * 6 * dt;
    } else {
      s.x += s.vx * dt; s.y += Math.sin(t * 1.4 + s.hue) * 5 * dt;
      if (s.x < 400) s.vx = Math.abs(s.vx); if (s.x > 1260) s.vx = -Math.abs(s.vx);
    }
  }
  if (rnd() < dt * .12 && birds.length < 5) birds.push({x:-30, y: rr(60,190), vx: rr(28,52), ph: rr(0,9)});
  for (const b of birds) b.x += b.vx * dt;
  birds = birds.filter(b => b.x < W + 40);
  for (const r of ripples){ r.r += 46 * dt; r.a -= .55 * dt; }
  ripples = ripples.filter(r => r.a > 0);
  for (const p of particles){ p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt; }
  particles = particles.filter(p => p.life > 0);

  if (phase === 'charging'){
    power += powerDir * dt * 1.15;
    if (power >= 1){ power = 1; powerDir = -1; }
    if (power <= 0){ power = 0; powerDir = 1; }
    aim = -0.72 + Math.sin(t * 1.7) * .07;
  }
  else if (phase === 'flying'){
    bob.vy += 760 * dt; bob.x += bob.vx * dt; bob.y += bob.vy * dt;
    if (bob.y >= WATER_Y + 4 && bob.vy > 0){
      if (bob.x < 420){ toastMsg('Too close to the pier — charge a little more', '#fca5a5'); phase = 'idle'; }
      else landBobber();
    }
    if (bob.x > W - 24){ bob.x = W - 24; landBobber(); }
  }
  else if (phase === 'waiting'){
    bob.y = WATER_Y + 6 + Math.sin(t * 2.6) * 2.5;
    if (rnd() < dt * 1.4) ripples.push({x: bob.x + rr(-8,8), r: 4, a: .5});
    if (t >= biteAt){
      phase = 'bite'; biteWindow = .95 + S.up.rod * .09; sfx('bite');
      ripples.push({x: bob.x, r: 10, a: .95});
      for (let i = 0; i < 14; i++) particles.push({x:bob.x,y:WATER_Y,vx:rr(-70,70),vy:rr(-150,-30),life:rr(.3,.6),r:rr(1.5,3.5),c:'#e0f2fe',grav:520});
    }
  }
  else if (phase === 'bite'){
    bob.y = WATER_Y + 14 + Math.sin(t * 22) * 3;
    biteWindow -= dt;
    if (biteWindow <= 0) loseFish('It slipped the hook… watch for the !');
  }
  else if (phase === 'reeling' && hooked){
    dirTimer -= dt;
    if (dirTimer <= 0){ dirTimer = rr(.7, 1.6); fishDir = rnd() < .72 ? 1 : -1; }
    const surge = Math.max(0, Math.sin(t * (2.1 + hooked.rarity * .35))) ** 3;
    const pull = hooked.strength * (0.55 + surge * 1.5) * clamp(fishStam, .25, 1.4);
    if (reelHeld){
      fishDist -= (7.5 + S.up.reel * 1.7) * dt * (fishDir > 0 ? .55 : 1.15);
      tension += (16 + pull * 30) * dt;
      fishStam -= dt * .16;
    } else {
      fishDist += pull * 5.2 * dt * fishDir;
      tension -= 34 * dt;
      fishStam += dt * .045;
    }
    tension = clamp(tension, 0, 130);
    bob.x = PIER_X + fishDist * 9 + Math.sin(t * 9) * 4;
    bob.y = WATER_Y + 10 + Math.sin(t * 13) * 4;
    if (rnd() < dt * 9) ripples.push({x: bob.x + rr(-16,16), r: 5, a: .7});
    if (rnd() < dt * 14) particles.push({x:bob.x,y:WATER_Y,vx:rr(-110,110),vy:rr(-210,-50),life:rr(.3,.7),r:rr(1.5,4),c:'#e0f2fe',grav:540});
    const limit = 100 + S.up.line * 9;
    if (tension >= limit) loseFish('The line snapped! Ease off in the red zone.');
    else if (fishDist <= 4) landFish();
    else if (fishDist >= 104) loseFish('It ran to deep water and shook free…');
  }
}

/* ---------------- drawing ---------------- */
function roundRect(x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function text(str,x,y,size,color,align,weight){
  ctx.font = (weight||'') + ' ' + size + 'px Georgia, serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str,x,y);
}
function drawFishShape(x,y,len,sp,flip,alpha,wiggle){
  const s = SPECIES[sp];
  ctx.save(); ctx.translate(x,y); ctx.scale(flip?-1:1,1); ctx.globalAlpha = alpha == null ? 1 : alpha;
  const wob = Math.sin((wiggle||0)) * len * .05;
  // tail
  ctx.fillStyle = s[7];
  ctx.beginPath(); ctx.moveTo(-len*.42,0);
  ctx.quadraticCurveTo(-len*.68,-len*.3+wob,-len*.62,-len*.34+wob);
  ctx.quadraticCurveTo(-len*.55,0,-len*.62,len*.34+wob);
  ctx.quadraticCurveTo(-len*.68,len*.3+wob,-len*.42,0); ctx.fill();
  // body
  const g = ctx.createLinearGradient(0,-len*.3,0,len*.3);
  g.addColorStop(0,s[5]); g.addColorStop(.62,s[5]); g.addColorStop(1,s[6]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-len*.48,0);
  ctx.quadraticCurveTo(-len*.1,-len*.34,len*.34,-len*.16);
  ctx.quadraticCurveTo(len*.55,-len*.05,len*.55,0);
  ctx.quadraticCurveTo(len*.55,len*.05,len*.34,len*.16);
  ctx.quadraticCurveTo(-len*.1,len*.34,-len*.48,0);
  ctx.fill();
  // fin
  ctx.fillStyle = s[7]; ctx.globalAlpha *= .9;
  ctx.beginPath(); ctx.moveTo(-len*.05,-len*.2);
  ctx.quadraticCurveTo(len*.08,-len*.42,len*.22,-len*.18);
  ctx.quadraticCurveTo(len*.05,-len*.12,-len*.05,-len*.2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(len*.02,len*.14,len*.13,len*.07,.6,0,7); ctx.fill();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  if (s[8]){ ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i=0;i<7;i++){ const px=-len*.32+i*len*.1, py=Math.sin(i*2.3)*len*.13;
      ctx.beginPath(); ctx.arc(px,py,len*.032,0,7); ctx.fill(); } }
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = Math.max(1.5,len*.02);
  ctx.beginPath(); ctx.arc(len*.3,0,len*.17,-1.1,1.1); ctx.stroke();
  ctx.fillStyle = '#10202e'; ctx.beginPath(); ctx.arc(len*.4,-len*.06,len*.045,0,7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len*.415,-len*.075,len*.016,0,7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(len*.52,len*.03,len*.05,.4,2.4); ctx.stroke();
  ctx.restore();
}
function drawScene(){
  const wtr = WATERS[S.water];
  const sky = ctx.createLinearGradient(0,0,0,WATER_Y);
  sky.addColorStop(0,wtr.sky[0]); sky.addColorStop(.62,wtr.sky[1]); sky.addColorStop(1,wtr.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0,0,W,WATER_Y+2);
  // stars at night / sparkle at dawn
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i=0;i<70;i++){ const sx=(i*173)%W, sy=(i*97)%300;
    ctx.globalAlpha = (S.water===2?.9:.28) * (0.4+0.6*Math.abs(Math.sin(t*.8+i)));
    ctx.fillRect(sx,sy,2,2); }
  ctx.globalAlpha = 1;
  // sun / moon + halo
  const sunX = 1010;
  const halo = ctx.createRadialGradient(sunX,wtr.sunY,10,sunX,wtr.sunY,190);
  halo.addColorStop(0,'rgba(255,240,200,.55)'); halo.addColorStop(1,'rgba(255,240,200,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX-200,wtr.sunY-200,400,400);
  ctx.fillStyle = wtr.sun; ctx.beginPath(); ctx.arc(sunX,wtr.sunY,S.water===2?34:44,0,7); ctx.fill();
  if (S.water===2){ ctx.fillStyle='rgba(180,195,220,.5)';
    [[-10,-6,7],[12,10,5],[4,-16,4]].forEach(c=>{ctx.beginPath();ctx.arc(sunX+c[0],wtr.sunY+c[1],c[2],0,7);ctx.fill();}); }
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,.20)';
  for (let i=0;i<5;i++){ const cx=((i*330 + t*7*(i%2?1:.6)) % (W+320))-160, cy=70+i*38;
    for (let k=0;k<4;k++){ ctx.beginPath(); ctx.ellipse(cx+k*44,cy+Math.sin(k)*6,52-k*7,17,0,0,7); ctx.fill(); } }
  // birds
  ctx.strokeStyle = 'rgba(10,25,45,.75)'; ctx.lineWidth = 2.4; ctx.lineCap='round';
  for (const b of birds){ const f=Math.sin(t*9+b.ph)*6;
    ctx.beginPath(); ctx.moveTo(b.x-11,b.y+f); ctx.quadraticCurveTo(b.x-3,b.y-4,b.x,b.y);
    ctx.quadraticCurveTo(b.x+3,b.y-4,b.x+11,b.y+f); ctx.stroke(); }
  // hills (two parallax ridges, seeded shapes)
  for (const [col,base,amp,off] of [[wtr.hill,392,86,0],[wtr.hill2,428,58,300]]){
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0,WATER_Y);
    for (let x=0;x<=W;x+=32){
      const y = base - Math.abs(Math.sin((x+off)*.0042))*amp - Math.sin((x+off)*.011)*16;
      ctx.lineTo(x,y);
    }
    ctx.lineTo(W,WATER_Y); ctx.closePath(); ctx.fill();
  }
  // pine silhouettes on near ridge
  ctx.fillStyle = wtr.hill2;
  for (let i=0;i<26;i++){ const x=430+i*34+((i*53)%17), y=428-Math.abs(Math.sin((x+300)*.0042))*58-Math.sin((x+300)*.011)*16;
    const h=26+((i*29)%22);
    ctx.beginPath(); ctx.moveTo(x,y-h); ctx.lineTo(x-9,y); ctx.lineTo(x+9,y); ctx.closePath(); ctx.fill();
    ctx.fillRect(x-1.6,y-4,3.2,7); }
  // water
  const wg = ctx.createLinearGradient(0,WATER_Y,0,H);
  wg.addColorStop(0,wtr.water[0]); wg.addColorStop(.45,wtr.water[1]); wg.addColorStop(1,wtr.water[2]);
  ctx.fillStyle = wg; ctx.fillRect(0,WATER_Y,W,H-WATER_Y);
  // sun glitter path
  for (let i=0;i<46;i++){
    const gy = WATER_Y+8+i*5.4, spread = 26+i*2.6;
    const gx = sunX + Math.sin(i*12.9 + t*1.6)*spread*.6;
    ctx.globalAlpha = .34*(1-i/52)*(0.6+0.4*Math.sin(t*3+i*2));
    ctx.fillStyle = wtr.sun;
    roundRect(gx-spread*.32,gy,spread*.64,2.6,1.3); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // wave lines
  ctx.strokeStyle = 'rgba(190,230,255,.20)'; ctx.lineWidth = 2;
  for (let row=0;row<7;row++){
    ctx.beginPath();
    for (let x=380;x<=W;x+=26){
      const y = WATER_Y+22+row*34+Math.sin(x*.02+t*1.8+row*1.7)*3;
      x===380?ctx.moveTo(x,y):ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  // underwater light rays + plants + rocks
  ctx.fillStyle='rgba(160,220,255,.05)';
  for (let i=0;i<4;i++){ ctx.beginPath();
    ctx.moveTo(560+i*190,WATER_Y); ctx.lineTo(640+i*190,WATER_Y);
    ctx.lineTo(560+i*190,H); ctx.lineTo(430+i*190,H); ctx.closePath(); ctx.fill(); }
  for (let i=0;i<22;i++){
    const x=420+i*40+((i*37)%19), hgt=44+((i*61)%66);
    ctx.strokeStyle = i%3?'rgba(52,160,120,.55)':'rgba(96,190,150,.5)'; ctx.lineWidth=4; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(x,H);
    ctx.quadraticCurveTo(x+Math.sin(t*1.3+i)*12,H-hgt*.6,x+Math.sin(t*1.3+i+1)*20,H-hgt); ctx.stroke();
  }
  ctx.fillStyle='rgba(16,34,52,.8)';
  [[520,706,90,26],[860,712,130,30],[1160,704,100,24]].forEach(r=>{
    ctx.beginPath(); ctx.ellipse(r[0],r[1],r[2],r[3],0,Math.PI,0); ctx.fill(); });
  // fish shadows below surface
  for (const s of shadows){
    const idx = Math.abs(Math.floor(s.hue)) % SPECIES.length;
    drawFishShape(s.x, s.y, s.size*2.1, idx, s.vx<0, .34, t*7+s.hue);
  }
  // ripples
  for (const r of ripples){
    ctx.strokeStyle = 'rgba(220,245,255,'+Math.max(0,r.a).toFixed(3)+')'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(r.x,WATER_Y+8,r.r,r.r*.26,0,0,7); ctx.stroke();
  }
}
function drawPierAndAngler(){
  // pier deck + posts
  ctx.fillStyle = '#4a3421'; ctx.fillRect(0,438,392,16);
  ctx.fillStyle = '#5d422a';
  for (let x=6;x<392;x+=46) ctx.fillRect(x,438,40,16);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  for (let x=6;x<392;x+=46) ctx.fillRect(x,450,40,4);
  ctx.fillStyle = '#3a2817';
  [40,150,260,360].forEach(x=>ctx.fillRect(x,454,15,H-454));
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  [40,150,260,360].forEach(x=>ctx.fillRect(x,454,4,H-454));
  // lantern on a post
  ctx.fillStyle='#2c1e10'; ctx.fillRect(96,330,7,110);
  const flick = .85+.15*Math.sin(t*11)+.06*Math.sin(t*23);
  const lg = ctx.createRadialGradient(100,322,4,100,322,86);
  lg.addColorStop(0,'rgba(255,205,110,'+(.75*flick)+')'); lg.addColorStop(1,'rgba(255,205,110,0)');
  ctx.fillStyle=lg; ctx.fillRect(8,230,184,184);
  ctx.fillStyle='#1f2937'; roundRect(86,304,28,36,5); ctx.fill();
  ctx.fillStyle='#ffd98a'; roundRect(91,309,18,26,4); ctx.fill();
  ctx.fillStyle='#1f2937'; ctx.fillRect(82,298,36,7);
  // crate + bucket
  ctx.fillStyle='#6b4c2c'; ctx.fillRect(150,402,52,36);
  ctx.strokeStyle='#4a3421'; ctx.lineWidth=3; ctx.strokeRect(150,402,52,36);
  ctx.beginPath(); ctx.moveTo(150,402); ctx.lineTo(202,438); ctx.moveTo(202,402); ctx.lineTo(150,438); ctx.stroke();
  ctx.fillStyle='#7c8da6'; ctx.beginPath(); ctx.moveTo(222,404); ctx.lineTo(258,404); ctx.lineTo(252,438); ctx.lineTo(228,438); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#aebfd6'; ctx.fillRect(220,398,40,8);
  // angler (seated silhouette with hat + scarf)
  const ax=300, ay=438, bobA=Math.sin(t*1.8)*1.6;
  ctx.strokeStyle='#16283f'; ctx.lineCap='round';
  ctx.lineWidth=13; ctx.beginPath(); ctx.moveTo(ax,ay-6); ctx.lineTo(ax+34,ay-2); ctx.stroke();      // leg
  ctx.lineWidth=11; ctx.beginPath(); ctx.moveTo(ax+34,ay-2); ctx.lineTo(ax+38,ay+26); ctx.stroke(); // shin
  ctx.lineWidth=19; ctx.beginPath(); ctx.moveTo(ax-4,ay-8); ctx.lineTo(ax+2,ay-58+bobA); ctx.stroke(); // torso
  ctx.fillStyle='#1d3552'; ctx.beginPath(); ctx.arc(ax+6,ay-76+bobA,15,0,7); ctx.fill();            // head
  ctx.fillStyle='#c98f3d'; ctx.beginPath(); ctx.ellipse(ax+6,ay-86+bobA,27,7,-.08,0,7); ctx.fill(); // hat brim
  ctx.beginPath(); ctx.ellipse(ax+6,ay-93+bobA,15,10,0,Math.PI,0); ctx.fill();                       // hat top
  ctx.strokeStyle='#d6455a'; ctx.lineWidth=8;
  ctx.beginPath(); ctx.moveTo(ax-6,ay-62+bobA); ctx.quadraticCurveTo(ax-26,ay-44+bobA,ax-30+Math.sin(t*2.6)*4,ay-22); ctx.stroke(); // scarf
  // arms to rod handle
  const bend = phase==='reeling' ? clamp(tension,0,100)/100 : phase==='charging' ? power*.35 : .08;
  const tip = {x: ROD_TIP.x - bend*36, y: ROD_TIP.y + bend*44 + bobA};
  ctx.strokeStyle='#16283f'; ctx.lineWidth=10;
  ctx.beginPath(); ctx.moveTo(ax+4,ay-50+bobA); ctx.lineTo(344,392+bobA); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax+4,ay-44+bobA); ctx.lineTo(330,404+bobA); ctx.stroke();
  // rod (curved, bends under tension)
  ctx.strokeStyle='#7a4a21'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.moveTo(318,412+bobA);
  ctx.quadraticCurveTo(380,318+bend*30,tip.x,tip.y); ctx.stroke();
  ctx.strokeStyle='#a06a33'; ctx.lineWidth=2.4;
  ctx.beginPath(); ctx.moveTo(318,412+bobA);
  ctx.quadraticCurveTo(380,318+bend*30,tip.x,tip.y); ctx.stroke();
  return tip;
}
function drawLineAndBobber(tip){
  if (phase==='idle' || phase==='caught') return;
  ctx.strokeStyle='rgba(240,250,255,.85)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(tip.x,tip.y);
  if (phase==='charging'){
    const px=tip.x+Math.cos(aim)*46, py=tip.y+Math.sin(aim)*46;
    ctx.lineTo(px,py);
    ctx.fillStyle='#ef4444'; ctx.beginPath(); ctx.arc(px,py,6,0,7); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(px,py-2.4,6,Math.PI,0); ctx.fill();
    // trajectory preview dots
    const speed=430+power*(520+S.up.rod*45);
    let x=tip.x,y=tip.y,vx=Math.cos(aim)*speed,vy=Math.sin(aim)*speed;
    ctx.fillStyle='rgba(253,230,138,.85)';
    for (let i=0;i<26;i++){ const dt=.055; vy+=760*dt; x+=vx*dt; y+=vy*dt;
      if (y>WATER_Y) break;
      if (i%2===0){ ctx.beginPath(); ctx.arc(x,y,3.2,0,7); ctx.fill(); } }
    return;
  }
  const sag = phase==='flying' ? 0 : 26;
  ctx.quadraticCurveTo((tip.x+bob.x)/2, Math.max(tip.y,bob.y)+sag, bob.x, bob.y);
  ctx.stroke();
  // bobber
  ctx.fillStyle='#ef4444'; ctx.beginPath(); ctx.arc(bob.x,bob.y,7,0,7); ctx.fill();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(bob.x,bob.y-2.6,7,Math.PI,0); ctx.fill();
  ctx.strokeStyle='#334155'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(bob.x,bob.y-8); ctx.lineTo(bob.x,bob.y-15); ctx.stroke();
  if (phase==='bite'){
    const s=1+Math.sin(t*16)*.14;
    ctx.save(); ctx.translate(bob.x,bob.y-58); ctx.scale(s,s);
    ctx.fillStyle='#fbbf24'; ctx.beginPath(); ctx.arc(0,0,24,0,7); ctx.fill();
    ctx.strokeStyle='#92400e'; ctx.lineWidth=3; ctx.stroke();
    text('!',0,2,36,'#7c2d12','center','bold');
    ctx.restore();
  }
  if (phase==='reeling' && hooked){
    drawFishShape(bob.x, WATER_Y+34+Math.sin(t*10)*5, 74+hooked.rarity*16, hooked.idx, fishDir<0, .92, t*13);
  }
}

/* ---------------- HUD & overlays ---------------- */
let buttons = [];
function button(x,y,w,h,label,fn,opts){
  opts = opts || {};
  buttons.push({x,y,w,h,fn,disabled:!!opts.disabled});
  const hov = pointer.x>=x && pointer.x<=x+w && pointer.y>=y && pointer.y<=y+h;
  ctx.globalAlpha = opts.disabled ? .45 : 1;
  ctx.fillStyle = opts.fill || (hov ? 'rgba(30,64,110,.95)' : 'rgba(13,34,60,.88)');
  roundRect(x,y,w,h,10); ctx.fill();
  ctx.strokeStyle = opts.stroke || 'rgba(147,197,253,.55)'; ctx.lineWidth=1.6; ctx.stroke();
  text(label,x+w/2,y+h/2+1,opts.size||17,opts.color||'#e2f0ff','center','bold');
  ctx.globalAlpha = 1;
}
function panel(x,y,w,h){
  ctx.fillStyle='rgba(6,18,36,.92)'; roundRect(x,y,w,h,16); ctx.fill();
  ctx.strokeStyle='rgba(147,197,253,.5)'; ctx.lineWidth=2; ctx.stroke();
}
function drawHUD(){
  buttons = [];
  // title
  text('MOONLIT TACKLE',28,36,30,'#fde68a','left','bold');
  text(WATERS[S.water].name+' · '+WATERS[S.water].sub,28,64,15,'#bcd7f5');
  // coins / streak / journal
  panel(952,16,300,58);
  ctx.fillStyle='#f6c453'; ctx.beginPath(); ctx.arc(982,45,13,0,7); ctx.fill();
  ctx.fillStyle='#c98a12'; ctx.beginPath(); ctx.arc(982,45,9,0,7); ctx.fill();
  text(String(S.coins),1006,46,24,'#fde68a','left','bold');
  text('streak ×'+S.streak,1086,34,15,'#f9a8d4');
  text('journal '+speciesCount()+'/'+SPECIES.length,1086,58,15,'#a7f3d0');
  // quest ribbon
  const q = quest();
  if (q){
    panel(28,84,330,44);
    text('Quest: '+q.text,44,100,15,'#e2f0ff');
    const v=Math.min(questValue(q),q.goal);
    ctx.fillStyle='rgba(255,255,255,.16)'; roundRect(44,112,220,9,4); ctx.fill();
    ctx.fillStyle='#6ee7b7'; roundRect(44,112,220*v/q.goal,9,4); ctx.fill();
    text(v+'/'+q.goal+'  ·  +'+q.reward,274,117,14,'#a7f3d0');
  }
  // water tabs
  WATERS.forEach((w,i)=>{
    const locked = S.earned < w.unlock;
    button(28+i*168,640,156,44,(locked?'🔒 ':'')+w.name,()=>{
      if (locked){ toastMsg('Earn '+w.unlock+' total coins to unlock '+w.name,'#fca5a5'); return; }
      if (phase!=='idle'){ toastMsg('Reel in first!','#fca5a5'); return; }
      S.water=i; shadows=[]; save(); sfx('click');
    },{fill:S.water===i?'rgba(146,64,14,.92)':undefined,size:16});
  });
  // bait selector
  BAITS.forEach((b,i)=>{
    button(560+i*150,640,140,44,b.name+(b.cost?' · '+b.cost:''),()=>{
      S.bait=i; save(); sfx('click'); toastMsg(b.name+': '+b.desc,'#bae6fd');
    },{fill:S.bait===i?'rgba(20,83,45,.95)':undefined,size:14});
  });
  button(1028,640,104,44,'Shop',()=>{overlay='shop';sfx('click');});
  button(1144,640,104,44,'Journal',()=>{overlay='journal';sfx('click');});
  button(1188,84,64,40,S.muted?'🔇':'🔊',()=>{S.muted=!S.muted;save();},{size:18});
  button(1108,84,68,40,'Help',()=>{overlay='help';sfx('click');},{size:15});

  // phase prompts / meters
  if (phase==='idle' && !overlay)
    text('Hold anywhere (or SPACE) to charge your cast',640,120,21,'rgba(255,255,255,.92)','center','bold');
  if (phase==='charging'){
    panel(440,86,400,58);
    text('CAST POWER',640,104,15,'#bcd7f5','center','bold');
    ctx.fillStyle='rgba(255,255,255,.16)'; roundRect(466,118,348,16,8); ctx.fill();
    const g=ctx.createLinearGradient(466,0,814,0);
    g.addColorStop(0,'#6ee7b7'); g.addColorStop(.65,'#fde68a'); g.addColorStop(1,'#f87171');
    ctx.fillStyle=g; roundRect(466,118,348*power,16,8); ctx.fill();
    const sweet=466+348*.78;
    ctx.fillStyle='#fff'; ctx.fillRect(sweet,114,3,24);
    text('sweet spot',sweet,152,12,'#fff','center');
  }
  if (phase==='waiting') text('…the water is thinking…',640,120,19,'rgba(255,255,255,.85)','center');
  if (phase==='bite') text('NOW! Tap / SPACE to hook!',640,120,27,'#fbbf24','center','bold');
  if (phase==='reeling' && hooked){
    panel(390,80,500,86);
    text('TENSION',640,98,14,'#bcd7f5','center','bold');
    const limit=100+S.up.line*9, frac=clamp(tension/limit,0,1);
    ctx.fillStyle='rgba(255,255,255,.16)'; roundRect(420,110,440,18,9); ctx.fill();
    ctx.fillStyle=frac>.82?'#ef4444':frac>.58?'#f59e0b':'#34d399';
    roundRect(420,110,440*frac,18,9); ctx.fill();
    ctx.fillStyle='rgba(239,68,68,.35)'; roundRect(420+440*.82,110,440*.18,18,9); ctx.fill();
    text('distance '+Math.max(0,fishDist).toFixed(0)+' m',470,146,15,'#e2f0ff');
    text(reelHeld?'REELING':'easing…',640,146,15,reelHeld?'#6ee7b7':'#fde68a','center','bold');
    text('stamina',700,146,14,'#bcd7f5');
    ctx.fillStyle='rgba(255,255,255,.16)'; roundRect(742,138,104,9,4); ctx.fill();
    ctx.fillStyle='#7dd3fc'; roundRect(742,138,104*clamp(fishStam/hooked.stamina,0,1),9,4); ctx.fill();
  }
  if (toast && t < toast.until){
    ctx.font='bold 19px Georgia, serif';
    const wdt=ctx.measureText(toast.text).width+44;
    panel(640-wdt/2,196,wdt,42);
    text(toast.text,640,218,19,toast.color,'center','bold');
  }
  if (flash>0){ ctx.fillStyle='rgba(255,255,255,'+(flash*.7)+')'; ctx.fillRect(0,0,W,H); }
}
function drawCatchCard(){
  if (phase!=='caught' || !catchCard) return;
  const f=catchCard, r=RARITY[f.rarity];
  ctx.fillStyle='rgba(3,10,24,.55)'; ctx.fillRect(0,0,W,H);
  panel(390,150,500,400);
  text(f.isNew?'NEW JOURNAL PAGE!':'CAUGHT!',640,196,26,f.isNew?'#6ee7b7':'#fde68a','center','bold');
  // glow behind fish
  const g=ctx.createRadialGradient(640,300,10,640,300,190);
  g.addColorStop(0,r.color+'55'); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g; ctx.fillRect(440,110,400,380);
  drawFishShape(640,296,232+f.rarity*18,f.idx,false,1,t*6);
  text(f.name,640,404,34,'#ffffff','center','bold');
  text('★'.repeat(r.stars)+'  '+r.name,640,436,19,r.color,'center','bold');
  text(f.kg.toFixed(2)+' kg'+(f.isBest?'  ·  personal best!':'')+'   ·   +'+f.coins+' coins',640,468,19,'#bcd7f5','center');
  button(520,494,240,44,'Keep fishing',()=>{phase='idle';catchCard=null;sfx('click');},
    {fill:'rgba(146,64,14,.95)',size:18});
}
function drawShop(){
  ctx.fillStyle='rgba(3,10,24,.62)'; ctx.fillRect(0,0,W,H);
  panel(340,120,600,470);
  text('TACKLE SHOP',640,162,30,'#fde68a','center','bold');
  text('coins: '+S.coins,640,194,17,'#bcd7f5','center');
  UPGRADES.forEach((u,i)=>{
    const lvl=S.up[u.key], cost=Math.round(u.base*Math.pow(1.85,lvl));
    const y=238+i*92;
    text(u.name,392,y,23,'#fff','left','bold');
    text(u.desc,392,y+28,15,'#93b8dd');
    for (let k=0;k<u.max;k++){
      ctx.fillStyle=k<lvl?'#f6c453':'rgba(255,255,255,.18)';
      roundRect(600+k*30,y-11,24,22,5); ctx.fill();
    }
    if (lvl>=u.max) text('MAX',812,y,19,'#6ee7b7','center','bold');
    else button(756,y-22,132,44,'Buy · '+cost,()=>{
      if (S.coins<cost){ toastMsg('Not enough coins yet','#fca5a5'); return; }
      S.coins-=cost; S.up[u.key]++; save(); sfx('coin');
      toastMsg(u.name+' upgraded to Lv '+S.up[u.key],'#6ee7b7');
    },{disabled:S.coins<cost,size:16});
  });
  text('Better bait = rarer fish. New waters unlock as lifetime earnings grow.',640,524,15,'#93b8dd','center');
  button(560,540,160,42,'Close',()=>{overlay=null;sfx('click');});
}
function drawJournal(){
  ctx.fillStyle='rgba(3,10,24,.62)'; ctx.fillRect(0,0,W,H);
  panel(190,86,900,548);
  text('FISHING JOURNAL',640,126,30,'#fde68a','center','bold');
  text(speciesCount()+' of '+SPECIES.length+' species · '+S.caught+' caught · '+S.earned+' coins earned',640,156,16,'#bcd7f5','center');
  SPECIES.forEach((s,i)=>{
    const col=i%4, row=Math.floor(i/4);
    const x=232+col*216, y=196+row*104, seen=S.journal[s[0]];
    ctx.fillStyle=seen?'rgba(20,48,84,.9)':'rgba(10,24,44,.9)';
    roundRect(x,y,200,92,12); ctx.fill();
    ctx.strokeStyle=RARITY[s[1]].color+'88'; ctx.lineWidth=1.6; ctx.stroke();
    if (seen){
      drawFishShape(x+100,y+34,118,i,false,1,2);
      text(s[0],x+100,y+66,15,'#fff','center','bold');
      text('×'+seen+' · best '+S.best[s[0]].toFixed(2)+'kg',x+100,y+83,12.5,'#93b8dd','center');
    } else {
      drawFishShape(x+100,y+34,118,i,false,.16,2);
      text('? ? ?',x+100,y+66,16,'#64748b','center','bold');
      text(RARITY[s[1]].name,x+100,y+83,12.5,RARITY[s[1]].color,'center');
    }
  });
  button(560,584,160,40,'Close',()=>{overlay=null;sfx('click');});
}
function drawHelp(){
  ctx.fillStyle='rgba(3,10,24,.62)'; ctx.fillRect(0,0,W,H);
  panel(340,110,600,490);
  text('HOW TO FISH',640,152,30,'#fde68a','center','bold');
  const lines=[
    '1 · HOLD to charge the cast, release to throw.',
    '    Land past the pier; the white tick is the sweet spot.',
    '2 · WAIT. A shadow will drift to your bobber.',
    '3 · When ! flashes, TAP fast to set the hook.',
    '4 · REEL by holding. Tension climbs as the fish surges —',
    '    release to ease off before the line snaps in the red.',
    '5 · Sell every catch automatically, buy rod / line / reel,',
    '    try glow bait, and unlock the Ember River & Moonlit Sea.',
    '',
    'Streaks pay bonus coins. Legends are real. Good luck, angler.',
  ];
  lines.forEach((l,i)=>text(l,392,200+i*34,17.5,'#dbeafe'));
  button(560,540,160,42,'Close',()=>{overlay=null;sfx('click');});
}
function drawParticles(){
  for (const p of particles){
    ctx.globalAlpha=clamp(p.life*1.6,0,1); ctx.fillStyle=p.c;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,7); ctx.fill();
  }
  ctx.globalAlpha=1;
}
function draw(){
  drawScene();
  const tip=drawPierAndAngler();
  drawLineAndBobber(tip);
  drawParticles();
  drawHUD();
  drawCatchCard();
  if (overlay==='shop') drawShop();
  if (overlay==='journal') drawJournal();
  if (overlay==='help') drawHelp();
}

/* ---------------- input ---------------- */
function toGame(e){
  const r=cv.getBoundingClientRect();
  const cx=(e.touches?e.touches[0].clientX:e.clientX), cy=(e.touches?e.touches[0].clientY:e.clientY);
  return {x:(cx-r.left)*W/r.width, y:(cy-r.top)*H/r.height};
}
function pressStart(p){
  pointer={...p,down:true}; audio();
  for (const b of buttons){
    if (!b.disabled && p.x>=b.x && p.x<=b.x+b.w && p.y>=b.y && p.y<=b.y+b.h){ b.fn(); return; }
  }
  if (overlay) return;
  if (phase==='idle') startCharge();
  else if (phase==='waiting' || phase==='bite') tryHook();
  else if (phase==='reeling') reelHeld=true;
  else if (phase==='caught'){ phase='idle'; catchCard=null; }
}
function pressEnd(){
  pointer.down=false;
  if (phase==='charging') releaseCast();
  reelHeld=false;
}
cv.addEventListener('mousedown',e=>pressStart(toGame(e)));
window.addEventListener('mouseup',pressEnd);
cv.addEventListener('mousemove',e=>{ const p=toGame(e); pointer.x=p.x; pointer.y=p.y; });
cv.addEventListener('touchstart',e=>{ e.preventDefault(); pressStart(toGame(e)); },{passive:false});
cv.addEventListener('touchend',e=>{ e.preventDefault(); pressEnd(); },{passive:false});
window.addEventListener('keydown',e=>{
  if (e.code==='Space' && !e.repeat){ e.preventDefault(); pressStart({x:-99,y:-99}); }
  if (e.code==='Escape') overlay=null;
  if (e.code==='KeyM'){ S.muted=!S.muted; save(); }
});
window.addEventListener('keyup',e=>{ if (e.code==='Space') pressEnd(); });

/* ---------------- screenshot staging (?shot=…) ---------------- */
if (SHOT){
  S.coins=486; S.earned=640; S.caught=23; S.streak=4; S.up={rod:2,line:2,reel:1};
  S.journal={'Pond Perch':5,'Copper Carp':4,'Lantern Koi':3,'Rainbow Trout':3,'Mud Catfish':2,
             'Amber Pike':2,'Glass Eel':1,'Aurora Salmon':1,'Golden Carp King':1,'Minnow Sprite':6};
  S.best={'Pond Perch':1.04,'Copper Carp':2.61,'Lantern Koi':2.88,'Rainbow Trout':2.1,'Mud Catfish':4.2,
          'Amber Pike':5.9,'Glass Eel':1.3,'Aurora Salmon':7.4,'Golden Carp King':9.8,'Minnow Sprite':.27};
  S.questIdx=5; S.rare=4; S.epic=1;
  if (SHOT==='play'){
    phase='reeling'; hooked={idx:12,name:'Aurora Salmon',rarity:3,kg:7.4,coins:264,strength:1.9,stamina:2.6};
    fishDist=46; fishStam=1.7; tension=64; reelHeld=true;
    bob={x:PIER_X+46*9,y:WATER_Y+10,vx:0,vy:0};
    for (let i=0;i<5;i++) ripples.push({x:bob.x+i*8-16,r:14+i*16,a:.8-i*.13});
    for (let i=0;i<36;i++) particles.push({x:bob.x+rr(-30,30),y:WATER_Y,vx:rr(-130,130),vy:rr(-240,-50),life:rr(.4,.9),r:rr(2,4.5),c:'#e0f2fe',grav:540});
    toastMsg('An Aurora Salmon surges — ease off!', '#fde68a');
  } else if (SHOT==='catch'){
    phase='caught';
    catchCard={idx:14,name:'Golden Carp King',rarity:4,kg:9.82,coins:812,isNew:true,isBest:true,at:0};
    for (let i=0;i<70;i++) particles.push({x:640+rr(-260,260),y:300+rr(-140,60),vx:rr(-60,60),vy:rr(-90,30),life:rr(.7,1.4),r:rr(2,5),
      c:['#fde68a','#6ee7b7','#7dd3fc','#f9a8d4'][i%4],grav:120});
  } else if (SHOT==='night'){
    S.water=2; phase='waiting'; bob={x:900,y:WATER_Y+6,vx:0,vy:0}; biteAt=1e9;
    shadows.push({x:820,y:WATER_Y+80,vx:0,target:900,size:44,hue:3,curious:true});
    for (let i=0;i<4;i++) ripples.push({x:900,r:12+i*18,a:.75-i*.15});
  } else if (SHOT==='charge'){
    phase='charging'; power=.78;
  }
  // pre-populate ambient life so stills look alive
  for (let i=0;i<6;i++) shadows.push({x:rr(480,1220),y:WATER_Y+rr(56,205),vx:rr(-14,14)||9,size:rr(24,50),hue:rr(0,360)});
  for (let i=0;i<3;i++) birds.push({x:rr(500,1050),y:rr(70,170),vx:36,ph:rr(0,9)});
}

/* ---------------- main loop ---------------- */
function frame(ts){
  const dt=Math.min(.05,(ts-lastTs)/1000||0); lastTs=ts;
  if (!SHOT || SHOT==='live') update(dt); else { t+=dt*.35;
    for (const p of particles){ p.life-=dt*.4; p.x+=p.vx*dt*.4; p.y+=p.vy*dt*.4; p.vy+=(p.grav||0)*dt*.4; }
    particles=particles.filter(p=>p.life>0);
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

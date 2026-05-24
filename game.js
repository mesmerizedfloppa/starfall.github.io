// ===== Starfall — казуальная игра на HTML5 Canvas =====
// Разработка с использованием AI-инструментов (Cursor + Claude)
// Полный цикл: концепция → механика → физика → визуал → билд

/* ─────────────────── CONFIGURATION ─────────────────── */
const CONFIG = {
    W: 800, H: 600,
    PLAYER_W: 110, PLAYER_H: 18,
    PLAYER_ACCEL: 0.9,
    PLAYER_FRICTION: 0.93,
    PLAYER_MAX_SPEED: 15,
    OBJECT_SIZE: 32,
    BASE_GRAVITY: 130,
    BASE_SPAWN_INTERVAL: 1.0,
    MIN_SPAWN_INTERVAL: 0.3,
    LEVEL_SCORE_HIT: 120,
    PARTICLES_MAX: 400,
    BG_STARS: 140,
    MAX_LIVES: 3,
};

const T = { STAR:'star', BLUE_STAR:'blue_star', METEOR:'meteor', BONUS:'bonus' };

const TC = {
    [T.STAR]:      { color:'#ffd700', glow:'#ffaa00', score:10, weight:38, sizeMul:1 },
    [T.BLUE_STAR]: { color:'#00d4ff', glow:'#0088ff', score:25, weight:15, sizeMul:0.9 },
    [T.METEOR]:    { color:'#ff3355', glow:'#cc0033', score:0,  weight:32, sizeMul:0.9 },
    [T.BONUS]:     { color:'#ff66cc', glow:'#ff3399', score:0,  weight:15, sizeMul:0.8 },
};

/* ─────────────────── UTILITY ─────────────────── */
const rand = (a,b) => Math.random()*(b-a)+a;
const randI = (a,b) => Math.floor(rand(a,b+1));
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

/* ─────────────────── FLOATING TEXT ─────────────────── */
class FloatText {
    constructor(x, y, text, color, size) {
        this.x = x; this.y = y;
        this.text = text;
        this.color = color || '#fff';
        this.size = size || 22;
        this.life = 0.8;
        this.maxLife = 0.8;
        this.vy = -80;
    }
    update(dt) {
        this.y += this.vy * dt;
        this.life -= dt;
    }
    get dead() { return this.life <= 0; }
}

/* ─────────────────── PARTICLE ─────────────────── */
class Particle {
    constructor(x, y, color, speed, life) {
        this.x = x; this.y = y;
        const a = rand(0, Math.PI*2);
        const s = rand(speed*0.3, speed);
        this.vx = Math.cos(a)*s;
        this.vy = Math.sin(a)*s;
        this.life = life || rand(0.4,0.9);
        this.maxLife = this.life;
        this.color = color;
        this.size = rand(2,5);
    }
    update(dt) {
        this.x += this.vx*dt;
        this.y += this.vy*dt;
        this.vy += 60*dt;
        this.life -= dt;
        this.size *= 0.997;
    }
    get dead() { return this.life <= 0; }
}

/* ─────────────────── STAR FIELD ─────────────────── */
class StarField {
    constructor(count) {
        this.layers = [];
        for (let d=0; d<3; d++) {
            const n = Math.floor(count/3);
            const stars = [];
            for (let i=0; i<n; i++) {
                stars.push({
                    x: rand(0,CONFIG.W), y: rand(0,CONFIG.H),
                    size: rand(0.3, 1.5+d*0.5),
                    bright: rand(0.3,1), phase: rand(0,Math.PI*2),
                    speed: 0.3+d*1.8, pulse: rand(0.5,2),
                });
            }
            this.layers.push(stars);
        }
    }
    update(dt) {
        for (const layer of this.layers)
            for (const s of layer) {
                s.y += s.speed*dt;
                if (s.y > CONFIG.H+5) { s.y = -5; s.x = rand(0,CONFIG.W); }
            }
    }
    render(ctx, t) {
        for (const layer of this.layers)
            for (const s of layer) {
                const p = 0.5+0.5*Math.sin(t*s.pulse+s.phase);
                ctx.globalAlpha = clamp(s.bright*p*0.6, 0, 0.8);
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size, 0, Math.PI*2);
                ctx.fill();
            }
        ctx.globalAlpha = 1;
    }
}

/* ─────────────────── PLAYER ─────────────────── */
class Player {
    constructor() {
        this.w = CONFIG.PLAYER_W;
        this.h = CONFIG.PLAYER_H;
        this.reset();
    }
    reset() {
        this.x = CONFIG.W/2 - this.w/2;
        this.y = CONFIG.H - this.h - 24;
        this.vx = 0;
        this.ax = 0;
    }
    setInput(dir) { this.ax = dir * CONFIG.PLAYER_ACCEL; }
    update(dt) {
        this.vx += this.ax * dt * 60;
        this.vx *= Math.pow(CONFIG.PLAYER_FRICTION, dt * 60);
        if (Math.abs(this.vx) > CONFIG.PLAYER_MAX_SPEED)
            this.vx = Math.sign(this.vx) * CONFIG.PLAYER_MAX_SPEED;
        if (Math.abs(this.vx) < 0.05) this.vx = 0;
        this.x += this.vx * dt * 60;
        this.x = clamp(this.x, 0, CONFIG.W-this.w);
    }
    get cx() { return this.x+this.w/2; }
    get cy() { return this.y+this.h/2; }
    getRect() { return { x:this.x, y:this.y, w:this.w, h:this.h }; }

    render(ctx, t) {
        const cx = this.cx, cy = this.cy;
        // glow aura
        const gr = ctx.createRadialGradient(cx,cy,0, cx,cy,this.w*0.7);
        gr.addColorStop(0,'rgba(0,255,200,0.18)');
        gr.addColorStop(1,'rgba(0,255,200,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(cx, cy, this.w*0.7, 0, Math.PI*2);
        ctx.fill();
        // body
        const grad = ctx.createLinearGradient(this.x,this.y, this.x,this.y+this.h);
        grad.addColorStop(0,'#00ffcc');
        grad.addColorStop(0.5,'#00ccaa');
        grad.addColorStop(1,'#0088aa');
        ctx.shadowColor = '#00ffcc';
        ctx.shadowBlur = 20;
        ctx.fillStyle = grad;
        const r2 = 6;
        ctx.beginPath();
        ctx.moveTo(this.x+r2, this.y);
        ctx.lineTo(this.x+this.w-r2, this.y);
        ctx.quadraticCurveTo(this.x+this.w,this.y, this.x+this.w,this.y+r2);
        ctx.lineTo(this.x+this.w, this.y+this.h-r2);
        ctx.quadraticCurveTo(this.x+this.w,this.y+this.h, this.x+this.w-r2,this.y+this.h);
        ctx.lineTo(this.x+r2, this.y+this.h);
        ctx.quadraticCurveTo(this.x,this.y+this.h, this.x,this.y+this.h-r2);
        ctx.lineTo(this.x, this.y+r2);
        ctx.quadraticCurveTo(this.x,this.y, this.x+r2,this.y);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

/* ─────────────────── FALLING OBJECT ─────────────────── */
class FallingObject {
    constructor(type, x) {
        this.type = type;
        const cfg = TC[type];
        this.size = CONFIG.OBJECT_SIZE*(cfg.sizeMul||1);
        this.x = x || rand(this.size, CONFIG.W-this.size);
        this.y = -this.size;
        this.vx = rand(-6,6);
        this.vy = 0;
        this.rot = 0;
        this.rotSpd = rand(-2.5,2.5);
        this.alive = true;
    }

    update(dt, gravity) {
        this.vy += gravity*dt;
        this.x += this.vx*dt;
        this.y += this.vy*dt;
        this.rot += this.rotSpd*dt;
        if (this.y > CONFIG.H+this.size+30) this.alive = false;
    }
    get cx() { return this.x; }
    get cy() { return this.y; }
    getRect() {
        const s = this.size*0.7;
        return { x:this.x-s/2, y:this.y-s/2, w:s, h:s };
    }
    missed() { return this.type === T.STAR || this.type === T.BLUE_STAR; }

    render(ctx, t) {
        const cfg = TC[this.type];
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rot);
        const s = this.size;
        if (this.type === T.METEOR) {
            ctx.shadowColor = cfg.glow;
            ctx.shadowBlur = 28;
            const g = ctx.createRadialGradient(0,0,0, 0,0,s/2);
            g.addColorStop(0,'#ff8888');
            g.addColorStop(0.4,cfg.color);
            g.addColorStop(1,cfg.glow);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, s/2*0.8, 0, Math.PI*2);
            ctx.fill();
            ctx.shadowBlur = 0;
            // fiery trail
            ctx.fillStyle = 'rgba(255,50,80,0.12)';
            ctx.beginPath();
            ctx.ellipse(-s*0.4, s*0.15, s*0.35, s*0.08, 0.4, 0, Math.PI*2);
            ctx.fill();
        } else if (this.type === T.BONUS) {
            ctx.shadowColor = cfg.glow;
            ctx.shadowBlur = 24;
            ctx.scale(0.7,0.7);
            ctx.beginPath();
            ctx.moveTo(0, -s/2*0.3);
            ctx.bezierCurveTo(-s/2,-s/2, -s/2,s/2*0.3, 0,s/2);
            ctx.bezierCurveTo(s/2,s/2*0.3, s/2,-s/2, 0,-s/2*0.3);
            ctx.closePath();
            const g = ctx.createRadialGradient(0,0,0, 0,0,s/2);
            g.addColorStop(0,'#ffccee');
            g.addColorStop(0.4,cfg.color);
            g.addColorStop(1,cfg.glow);
            ctx.fillStyle = g;
            ctx.fill();
            ctx.shadowBlur = 0;
        } else {
            // star / blue star
            ctx.shadowColor = cfg.glow;
            ctx.shadowBlur = 22;
            const spikes = 5;
            const outer = s/2, inner = outer*0.45;
            let rot = -Math.PI/2;
            const step = Math.PI/spikes;
            ctx.beginPath();
            for (let i=0; i<spikes; i++) {
                ctx.lineTo(Math.cos(rot)*outer, Math.sin(rot)*outer);
                rot += step;
                ctx.lineTo(Math.cos(rot)*inner, Math.sin(rot)*inner);
                rot += step;
            }
            ctx.closePath();
            const g = ctx.createRadialGradient(0,0,0, 0,0,outer);
            g.addColorStop(0,'#fff');
            g.addColorStop(0.3,cfg.color);
            g.addColorStop(1,cfg.glow);
            ctx.fillStyle = g;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
        ctx.restore();
    }
}

/* ─────────────────── MAIN GAME ─────────────────── */
class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.sf = new StarField(CONFIG.BG_STARS);
        this.player = new Player();
        this.objects = [];
        this.particles = [];
        this.floatTexts = [];
        this.state = 'menu';
        this.score = 0;
        this.highScore = parseInt(localStorage.getItem('starfall_hs')||'0');
        this.lives = CONFIG.MAX_LIVES;
        this.level = 1;
        this.levelProg = 0;
        this.spawnTimer = 0;
        this.t = 0;
        this.keys = {};
        this.combo = 0;
        this.comboTimer = 0;

        this._resize();
        window.addEventListener('resize', ()=>this._resize());

        this.bind();
        this.restart();
        this.loop = t=>this._loop(t);
        requestAnimationFrame(this.loop);
    }

    /* ─── Canvas sizing ─── */
    _resize() {
        const parent = this.canvas.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(window.devicePixelRatio||1, 2);
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.setTransform(1,0,0,1,0,0);
        this.ctx.scale(dpr, dpr);
        this.dispW = rect.width;
        this.dispH = rect.height;
        this.sc = this.dispW / CONFIG.W;
    }

    /* ─── Events ─── */
    bind() {
        document.addEventListener('keydown', e => {
            this.keys[e.key] = true;
            if (e.key===' '||e.key==='Escape') {
                e.preventDefault();
                if (this.state==='playing') this.state='paused';
                else if (this.state==='paused') this.state='playing';
            }
        });
        document.addEventListener('keyup', e => { this.keys[e.key]=false; });

        // touch
        this.canvas.addEventListener('touchmove', e => {
            e.preventDefault();
            if (this.state!=='playing') return;
            const rect = this.canvas.getBoundingClientRect();
            const touch = e.touches[0];
            const rx = (touch.clientX-rect.left)/rect.width;
            const target = rx*CONFIG.W - CONFIG.PLAYER_W/2;
            this.player.x = clamp(target, 0, CONFIG.W-CONFIG.PLAYER_W);
        }, {passive:false});

        document.getElementById('startBtn').onclick = ()=>{
            document.getElementById('startScreen').classList.add('hidden');
            document.getElementById('uiOverlay').classList.add('hidden');
            this.restart();
            this.state='playing';
        };
        document.getElementById('restartBtn').onclick = ()=>{
            document.getElementById('gameOverScreen').classList.add('hidden');
            document.getElementById('uiOverlay').classList.add('hidden');
            this.restart();
            this.state='playing';
        };
    }

    /* ─── State ─── */
    restart() {
        this.score=0; this.lives=CONFIG.MAX_LIVES;
        this.level=1; this.levelProg=0;
        this.spawnTimer=0; this.combo=0; this.comboTimer=0;
        this.objects=[]; this.particles=[]; this.floatTexts=[];
        this.player.reset();
        this._ui();
    }

    _gameOver() {
        this.state='gameover';
        if (this.score>this.highScore) {
            this.highScore=this.score;
            localStorage.setItem('starfall_hs', String(this.highScore));
        }
        document.getElementById('finalScore').textContent=this.score;
        document.getElementById('finalHighScore').textContent=this.highScore;
        document.getElementById('finalLevel').textContent=this.level;
        document.getElementById('gameOverScreen').classList.remove('hidden');
        document.getElementById('uiOverlay').classList.remove('hidden');
        this._ui();
    }

    _ui() {
        document.getElementById('score').textContent=this.score;
        document.getElementById('highScore').textContent=this.highScore;
        document.getElementById('level').textContent=this.level;
        const hearts = document.querySelectorAll('.heart');
        hearts.forEach((h,i)=>{
            if (i<this.lives) { h.classList.add('active'); h.classList.remove('lost'); }
            else { h.classList.remove('active'); h.classList.add('lost'); }
        });
    }

    /* ─── Spawning ─── */
    _spawnInterval() {
        const t = 1-(this.level-1)*0.055;
        return Math.max(CONFIG.MIN_SPAWN_INTERVAL, CONFIG.BASE_SPAWN_INTERVAL*t);
    }
    _gravity() { return CONFIG.BASE_GRAVITY+(this.level-1)*15; }

    _spawn() {
        const roll = Math.random()*100;
        let type;
        if (roll<38) type=T.STAR;
        else if (roll<53) type=T.BLUE_STAR;
        else if (roll<85) type=T.METEOR;
        else type=T.BONUS;
        const x = rand(CONFIG.OBJECT_SIZE*0.5, CONFIG.W-CONFIG.OBJECT_SIZE*0.5);
        this.objects.push(new FallingObject(type,x));
    }

    /* ─── Particles ─── */
    _emit(x,y,color,count,speed,life) {
        for (let i=0; i<count; i++) {
            if (this.particles.length>=CONFIG.PARTICLES_MAX) break;
            this.particles.push(new Particle(x,y,color,speed||120,life));
        }
    }
    _floatText(x,y,text,color,size) {
        this.floatTexts.push(new FloatText(x,y,text,color,size));
    }

    /* ─── Update ─── */
    update(dt) {
        if (this.state!=='playing') return;
        this.t += dt;

        // input
        let dir=0;
        if (this.keys['ArrowLeft']||this.keys['a']||this.keys['A']) dir=-1;
        if (this.keys['ArrowRight']||this.keys['d']||this.keys['D']) dir=1;
        this.player.setInput(dir);

        this.sf.update(dt);
        this.player.update(dt);
        const grav = this._gravity();

        // spawn
        this.spawnTimer += dt;
        if (this.spawnTimer>=this._spawnInterval()) {
            this.spawnTimer=0;
            this._spawn();
        }

        // objects
        for (let i=this.objects.length-1; i>=0; i--) {
            const o = this.objects[i];
            o.update(dt, grav);
            if (!o.alive) {
                if (o.missed() && o.y>CONFIG.H+20) {
                    this.lives--;
                    this.combo=0; this.comboTimer=0;
                    this._emit(o.x, CONFIG.H, '#ff4455', 8, 80, 0.5);
                    this._ui();
                    if (this.lives<=0) { this._gameOver(); return; }
                }
                this.objects.splice(i,1);
                continue;
            }
            // collision
            if (this._collides(this.player, o)) {
                this._collect(o);
                this.objects.splice(i,1);
                if (this.state==='gameover') return;
            }
        }

        // combo timer
        if (this.comboTimer>0) {
            this.comboTimer-=dt;
            if (this.comboTimer<=0) this.combo=0;
        }

        // particles
        for (let i=this.particles.length-1; i>=0; i--) {
            this.particles[i].update(dt);
            if (this.particles[i].dead) this.particles.splice(i,1);
        }
        // float texts
        for (let i=this.floatTexts.length-1; i>=0; i--) {
            this.floatTexts[i].update(dt);
            if (this.floatTexts[i].dead) this.floatTexts.splice(i,1);
        }

        // level progression
        this.levelProg += dt*2.5;
        if (this.levelProg >= CONFIG.LEVEL_SCORE_HIT/10) {
            this.levelProg=0;
            this.level++;
            this._ui();
        }
    }

    _collides(p, o) {
        const r = o.getRect();
        return p.x<r.x+r.w && p.x+p.w>r.x && p.y<r.y+r.h && p.y+p.h>r.y;
    }

    _collect(o) {
        const cfg = TC[o.type];
        const cx=o.x, cy=o.y;

        if (o.type===T.STAR || o.type===T.BLUE_STAR) {
            this.combo++;
            this.comboTimer=1.5;
            const bonus = Math.floor(this.combo/5)*5;
            const pts = cfg.score+bonus;
            this.score += pts;
            this._emit(cx,cy,cfg.color,14,100,0.6);
            this._floatText(cx, cy-10, `+${pts}`, cfg.color);
        } else if (o.type===T.METEOR) {
            this.lives--;
            this.combo=0; this.comboTimer=0;
            this._emit(cx,cy,cfg.color,22,160,0.7);
            this._floatText(cx, cy-10, '☠', '#ff3355', 30);
            this._ui();
            if (this.lives<=0) { this._gameOver(); return; }
        } else if (o.type===T.BONUS) {
            this.lives = Math.min(this.lives+1, CONFIG.MAX_LIVES);
            this.combo++;
            this.comboTimer=1.5;
            this._emit(cx,cy,cfg.color,18,130,0.7);
            this._floatText(cx, cy-10, '+1 ♥', '#ff66cc');
        }
        this._ui();
    }

    /* ─── Render ─── */
    render() {
        const ctx = this.ctx;
        const W=this.dispW, H=this.dispH, s=this.sc;
        ctx.clearRect(0,0,W,H);

        ctx.save();
        ctx.scale(s,s);

        // background
        const bg = ctx.createRadialGradient(
            CONFIG.W*0.5, CONFIG.H*0.35, 0,
            CONFIG.W*0.5, CONFIG.H*0.35, CONFIG.W*0.75
        );
        bg.addColorStop(0,'#1a1a42');
        bg.addColorStop(0.5,'#0d0d28');
        bg.addColorStop(1,'#04040e');
        ctx.fillStyle = bg;
        ctx.fillRect(0,0,CONFIG.W,CONFIG.H);

        // star field
        this.sf.render(ctx, this.t);

        // nebula glow
        ctx.globalAlpha = 0.06;
        const ng = ctx.createRadialGradient(rand(100,700),rand(100,500),0, CONFIG.W*0.5,CONFIG.H*0.4,CONFIG.W*0.5);
        ng.addColorStop(0,'#6633cc');
        ng.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle = ng;
        ctx.fillRect(0,0,CONFIG.W,CONFIG.H);
        ctx.globalAlpha = 1;

        // objects
        for (const o of this.objects) o.render(ctx, this.t);

        // particles
        for (const p of this.particles) {
            const a = clamp(p.life/p.maxLife,0,1);
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size*a, 0, Math.PI*2);
            ctx.fill();
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0;

        // float texts
        for (const ft of this.floatTexts) {
            const a = clamp(ft.life/ft.maxLife,0,1);
            ctx.globalAlpha = a;
            ctx.fillStyle = ft.color;
            ctx.font = `bold ${ft.size}px "Segoe UI",sans-serif`;
            ctx.textAlign = 'center';
            ctx.shadowColor = ft.color;
            ctx.shadowBlur = 14;
            ctx.fillText(ft.text, ft.x, ft.y);
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0;

        // player
        this.player.render(ctx, this.t);

        // combo
        if (this.combo>=3 && this.comboTimer>0) {
            ctx.save();
            const pulse = 0.9+0.1*Math.sin(this.t*6);
            ctx.globalAlpha = clamp(this.comboTimer/1.5,0,1);
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 30;
            ctx.fillStyle = '#ffd700';
            ctx.font = `bold ${22*pulse}px "Segoe UI",sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`🔥 ×${this.combo}`, CONFIG.W/2, 42);
            ctx.restore();
        }

        // pause
        if (this.state==='paused') {
            ctx.fillStyle='rgba(0,0,0,0.55)';
            ctx.fillRect(0,0,CONFIG.W,CONFIG.H);
            ctx.fillStyle='#fff';
            ctx.font='bold 38px "Segoe UI",sans-serif';
            ctx.textAlign='center';
            ctx.fillText('ПАУЗА', CONFIG.W/2, CONFIG.H/2-10);
            ctx.font='16px "Segoe UI",sans-serif';
            ctx.fillStyle='rgba(255,255,255,0.5)';
            ctx.fillText('Пробел / Esc — продолжить', CONFIG.W/2, CONFIG.H/2+40);
        }

        // bottom gradient
        const bot = ctx.createLinearGradient(0,CONFIG.H-60,0,CONFIG.H);
        bot.addColorStop(0,'rgba(0,0,0,0)');
        bot.addColorStop(1,'rgba(0,0,0,0.3)');
        ctx.fillStyle = bot;
        ctx.fillRect(0,CONFIG.H-60,CONFIG.W,60);

        ctx.restore();

        // vignette (unscaled)
        const vig = ctx.createRadialGradient(W/2,H/2, W*0.25, W/2,H/2, W*0.7);
        vig.addColorStop(0,'rgba(0,0,0,0)');
        vig.addColorStop(1,'rgba(0,0,0,0.35)');
        ctx.fillStyle = vig;
        ctx.fillRect(0,0,W,H);
    }

    /* ─── Loop ─── */
    _loop(ts) {
        const dt = Math.min((ts-(this._lastTs||ts))/1000, 0.05);
        this._lastTs = ts;
        this.update(dt);
        this.render();
        requestAnimationFrame(this.loop);
    }
}

/* ─── START ─── */
window.addEventListener('load', ()=>new Game());

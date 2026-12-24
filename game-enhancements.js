(() => {
  const style = document.createElement('style');
  style.textContent = `
    #upgradeHUD{position:fixed;left:20px;bottom:112px;z-index:4;pointer-events:none;
      width:min(265px,calc(100vw - 40px));color:#f7f0dc;font:12px Tahoma,Arial,sans-serif}
    #upgradeHUD .u-card{background:linear-gradient(145deg,#102b2be8,#1b3838e8);
      border:1px solid #dfc58a66;border-radius:15px;padding:12px 14px;
      box-shadow:0 8px 28px #07181955;backdrop-filter:blur(12px)}
    #upgradeHUD .u-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:9px}
    #upgradeHUD .u-title{font-weight:700;font-size:13px;color:#f0d69c}
    #upgradeHUD .u-time{font:11px Arial;color:#d8e0d3;direction:ltr}
    #upgradeHUD .u-row{display:flex;justify-content:space-between;align-items:center;margin:7px 0;color:#d9e2d8}
    #upgradeHUD .u-track{height:7px;border-radius:20px;background:#ffffff20;overflow:hidden;margin-top:5px}
    #upgradeHUD .u-fill{height:100%;width:100%;border-radius:20px;background:linear-gradient(90deg,#d5a85d,#f1d18b);transition:width .12s}
    #upgradeHUD .u-actions{display:flex;gap:6px;margin-top:10px;pointer-events:auto}
    #upgradeHUD button{flex:1;border:1px solid #d8c28b66;border-radius:8px;padding:8px 6px;
      color:#f6edda;background:#294747;font:11px Tahoma;cursor:pointer}
    #upgradeHUD button:hover{background:#3a605b}
    #upgradeToast{position:fixed;top:22%;left:50%;transform:translate(-50%,-10px);
      z-index:20;opacity:0;pointer-events:none;padding:12px 18px;border-radius:12px;
      color:#f8edcf;background:#173433ed;border:1px solid #e4c47c88;
      box-shadow:0 10px 35px #0005;font:13px Tahoma;text-align:center;
      transition:opacity .25s,transform .25s}
    #upgradeToast.show{opacity:1;transform:translate(-50%,0)}
    #pauseScreen{position:fixed;inset:0;z-index:15;display:none;place-items:center;
      background:#07191bb8;backdrop-filter:blur(8px);font-family:Tahoma,Arial,sans-serif;color:#fff}
    #pauseScreen .pause-card{width:min(390px,90vw);padding:26px;border-radius:20px;
      text-align:center;background:#173334f5;border:1px solid #dfc58a77;box-shadow:0 20px 70px #0007}
    #pauseScreen h2{margin:0 0 8px;color:#f0d69c}
    #pauseScreen p{font-size:13px;line-height:1.8;color:#d8e0d3}
    #pauseScreen .pause-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
    #pauseScreen button{padding:11px;border-radius:9px;border:1px solid #dfc58a77;
      background:#294747;color:#fff;font:12px Tahoma;cursor:pointer}
    #pauseScreen button.primary{background:#e5c27c;color:#203534;font-weight:bold}
    body.photo-mode .hud,body.photo-mode #upgradeHUD{display:none!important}
    @media(max-width:650px){
      #upgradeHUD{left:10px;bottom:155px;width:190px}
      #upgradeHUD .u-card{padding:9px 10px}
      #upgradeHUD .u-actions button{font-size:10px;padding:7px 3px}
    }
  `;
  document.head.appendChild(style);

  const hud = document.createElement('div');
  hud.id = 'upgradeHUD';
  hud.innerHTML = `
    <div class="u-card">
      <div class="u-head"><span class="u-title">استكشاف عرعر</span><span class="u-time" id="uClock">12:00</span></div>
      <div class="u-row"><span>الطاقة</span><span id="uStaminaText">100%</span></div>
      <div class="u-track"><div class="u-fill" id="uStamina"></div></div>
      <div class="u-row"><span>المسافة المستكشفة</span><strong id="uDistance">0 م</strong></div>
      <div class="u-row"><span>الاتجاه</span><strong id="uCompass">شمال</strong></div>
      <div class="u-actions">
        <button id="uPause">إيقاف مؤقت</button>
        <button id="uPhoto">وضع التصوير</button>
      </div>
    </div>`;
  document.body.appendChild(hud);

  const toast = document.createElement('div');
  toast.id = 'upgradeToast';
  document.body.appendChild(toast);

  const pause = document.createElement('div');
  pause.id = 'pauseScreen';
  pause.innerHTML = `
    <div class="pause-card">
      <div style="font-size:28px;margin-bottom:8px">Ⅱ</div>
      <h2>اللعبة متوقفة</h2>
      <p>خذ استراحة قصيرة، ثم تابع استكشاف عالم عرعر من حيث توقفت.</p>
      <div class="pause-actions">
        <button class="primary" id="uResume">متابعة اللعب</button>
        <button id="uReset">العودة للبداية</button>
      </div>
    </div>`;
  document.body.appendChild(pause);

  let stamina = 100;
  let distance = 0;
  let lastPosition = null;
  let paused = false;
  let photoMode = false;
  let toastTimer = 0;
  let lastUi = 0;
  const found = new Set();

  function notify(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function setPaused(value) {
    if (!playing || mapOpen) return;
    paused = value;
    pause.style.display = paused ? 'grid' : 'none';
    document.getElementById('uPause').textContent = paused ? 'استئناف' : 'إيقاف مؤقت';
    if (paused) keys = {};
  }

  const originalUpdate = update;
  update = function(dt) {
    if (paused) return;
    const movingInput = !!(keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
      keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight);
    const sprintRequested = !!(keys.ShiftLeft || keys.ShiftRight);
    const oldLeft = keys.ShiftLeft, oldRight = keys.ShiftRight;
    if (sprintRequested && movingInput && stamina > 0) stamina = Math.max(0, stamina - 26 * dt);
    else stamina = Math.min(100, stamina + 16 * dt);
    if (stamina <= 0.1) { keys.ShiftLeft = false; keys.ShiftRight = false; }
    originalUpdate(dt);
    keys.ShiftLeft = oldLeft; keys.ShiftRight = oldRight;
  };

  document.getElementById('uPause').addEventListener('click', () => setPaused(!paused));
  document.getElementById('uResume').addEventListener('click', () => setPaused(false));
  document.getElementById('uReset').addEventListener('click', () => {
    reset(); distance = 0; lastPosition = null; found.clear(); stamina = 100;
    setPaused(false); drawMini(); notify('بدأت جولة استكشاف جديدة');
  });
  document.getElementById('uPhoto').addEventListener('click', () => {
    photoMode = !photoMode;
    document.body.classList.toggle('photo-mode', photoMode);
    notify(photoMode ? 'وضع التصوير مفعّل · اضغط F2 لإظهار الواجهة' : 'تمت استعادة واجهة اللعب');
  });

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyP' && playing && !mapOpen) {
      e.preventDefault(); setPaused(!paused);
    }
    if (e.code === 'F2') {
      e.preventDefault();
      photoMode = !photoMode;
      document.body.classList.toggle('photo-mode', photoMode);
      if (!photoMode) notify('تمت استعادة واجهة اللعب');
    }
    if (e.code === 'Escape' && paused) setPaused(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing && !mapOpen) setPaused(true);
  });

  const directions = ['شمال','شمال شرق','شرق','جنوب شرق','جنوب','جنوب غرب','غرب','شمال غرب'];
  const palette = [
    [0, [94,151,190], [174,205,218]],
    [.22, [232,158,112], [222,188,151]],
    [.5, [12,26,48], [49,65,82]],
    [.76, [226,157,119], [211,183,155]],
    [1, [94,151,190], [174,205,218]]
  ];
  function mix(a,b,t){return a.map((v,i)=>Math.round(v+(b[i]-v)*t))}
  function rgb(v){return 'rgb('+v.join(',')+')'}
  function updateSky(now) {
    const phase = (now % 240000) / 240000;
    let a = palette[0], b = palette[1];
    for (let i=1;i<palette.length;i++) if (phase <= palette[i][0]) { a=palette[i-1]; b=palette[i]; break; }
    const t = (phase-a[0]) / (b[0]-a[0]);
    const top = rgb(mix(a[1],b[1],t));
    const mid = rgb(mix(a[2],b[2],t));
    document.body.style.background = 'linear-gradient('+top+','+mid+' 56%,#d4c19e 78%,#a88b68)';
    const mins = Math.floor(phase*24*60);
    const hh = String(Math.floor(mins/60)).padStart(2,'0');
    const mm = String(mins%60).padStart(2,'0');
    document.getElementById('uClock').textContent = hh+':'+mm;
  }

  function tick(now) {
    if (typeof pos !== 'undefined' && playing && !mapOpen && !paused) {
      if (lastPosition) distance += Math.hypot(pos[0]-lastPosition[0], pos[1]-lastPosition[1]);
      lastPosition = [pos[0],pos[1]];
    } else if (typeof pos !== 'undefined') lastPosition = [pos[0],pos[1]];

    if (now-lastUi > 140) {
      const bar = document.getElementById('uStamina');
      bar.style.width = stamina.toFixed(1)+'%';
      bar.style.background = stamina < 25
        ? 'linear-gradient(90deg,#b85e4c,#e9a078)'
        : 'linear-gradient(90deg,#d5a85d,#f1d18b)';
      document.getElementById('uStaminaText').textContent = Math.round(stamina)+'%';
      document.getElementById('uDistance').textContent = Math.round(distance).toLocaleString('ar-SA')+' م';
      const angle = ((yaw % (Math.PI*2)) + Math.PI*2) % (Math.PI*2);
      document.getElementById('uCompass').textContent = directions[Math.round(angle/(Math.PI/4))%8];
      updateSky(Date.now());

      const milestones = [[100,'مستكشف مبتدئ · قطعت 100 متر'],[500,'مستكشف نشيط · قطعت 500 متر'],[1000,'رحّالة عرعر · قطعت كيلومتراً']];
      for (const [mark,message] of milestones) {
        if (distance >= mark && !found.has(mark)) { found.add(mark); notify('🏆 '+message); }
      }
      lastUi = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
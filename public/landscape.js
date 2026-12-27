'use strict';
{
  const stone = $('.monolith');
  stone.addEventListener('click', () => {
    if (paused || reduced.matches) return;
    stone.classList.add('reset');
    // Restart the four CSS animations together without replacing the focused button.
    void stone.offsetWidth;
    stone.classList.remove('reset');
  });

  // Each row is a contour on the same surface. Render once per size and theme,
  // keeping the animation budget for the mark and the interactive playground.
  const canvas = $('#highlands');
  const ctx = canvas.getContext('2d');
  function drawLandscape() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !ctx) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.scale(ratio, ratio);
    const dark = root.dataset.theme === 'dark';
    const mobile = w < 760;
    let seed = 2183;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const samples = Array.from({length:1024}, () => random() - .5);
    function noise(x) {
      const i = Math.floor(x), f = x - i;
      return samples[i & 1023] + (samples[(i + 1) & 1023] - samples[i & 1023]) * f * f * (3 - 2 * f);
    }
    ctx.fillStyle = dark ? '#b4dfff' : '#4b7bbb';
    for (let i = 0; i < w*h/3050; i++) {
      const x = random() * w, y = random() * h;
      const size = .55 + 1.45 * random() ** 4;
      if (Math.abs(x / w - .5) < .25 && y / h > .32) continue;
      ctx.globalAlpha = (.09 + random() ** 2 * .55) * (dark ? 1 : .66);
      ctx.beginPath();
      ctx.arc(x,y,size/2,0,Math.PI*2);
      ctx.fill();
    }

    const scale = Math.min(h, 950) * (mobile ? .39 : 1);
    const ridge = (x,t,k) => {
      const u = x + .08 * t * Math.sin(x * 13 + k);
      const peaks = .54 + .21 * Math.cos(u*21 + k*1.7) + .19 * Math.sin(40*u+k*.6)
        + .24 * noise(17*u+21*k) + .13 * noise(62*u+7*k) + .045 * noise(165*u+9*k);
      const edge = Math.abs(2*x-1);
      return h - scale * ((.082 + .48 * edge ** 1.85) * (.36 + .64 * peaks) * (1 - .19*k)
        - .38 * t + .028 * Math.sin(23*u + t * 6 + k) + .018*noise(x*54+t*3.5+k));
    };
    const spacing = w > 1900 ? 4.5 : 3.4;
    for (let k=0; k<3; ++k) {
      const color = dark ? ['#609ad9','#8dc9ff','#accfff'][k] : ['#5886c6','#3975bc','#3568b3'][k];
      const base = dark ? '#070d17' : '#f7faff';
      ctx.fillStyle = base;
      ctx.globalAlpha = .86;
      ctx.beginPath();
      ctx.moveTo(0,h);
      for (let x=0; x<=w+2; x+=2) ctx.lineTo(x,ridge(x/w,0,k));
      ctx.lineTo(w,h);
      ctx.fill();
      ctx.fillStyle = ctx.strokeStyle = color;
      const rows = Math.ceil(scale*.45/spacing);
      for (let i=0; i<rows; ++i) {
        const t = i / rows;
        const light = (.32 + .68*Math.exp(-t*8)) * (dark ? 1 : .84);
        if (i % 3 === 0) {
          ctx.beginPath();
          for (let x=0; x<=w+3; x+=3) ctx.lineTo(x,ridge(x/w,t,k));
          ctx.lineWidth = .65;
          ctx.globalAlpha = light * (i === 0 ? .36 : .16);
          ctx.stroke();
        }
        for (let x=0; x<w; x+=spacing) {
          const dx = x + 8*Math.sin(10*t+x*.009+k) + (random()-.5)*.9;
          const y = ridge(dx/w,t,k);
          if (y>h) continue;
          const r = random();
          ctx.globalAlpha = light * (.18 + r*.61) * (.35+.65*Math.abs(2*dx/w-1));
          const size = .65+r*.88;
          ctx.fillRect(dx,y,size,size);
        }
      }
    }
    ctx.globalAlpha = 1;
    const mist = ctx.createLinearGradient(0,h*.77,0,h);
    mist.addColorStop(0,dark ? '#070c1400' : '#ffffff00');
    mist.addColorStop(1,dark ? '#070c14' : '#fff');
    ctx.fillStyle = mist;
    ctx.fillRect(0,h*.77,w,h*.23);
  }
  const observer = new ResizeObserver(drawLandscape);
  observer.observe(canvas);
  window.addEventListener('stane-motion',drawLandscape);
}

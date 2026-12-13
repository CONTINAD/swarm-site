/* Image picker: click, drag and drop, or paste (Ctrl+V). Opens a cropper (drag to move, scroll or slider to zoom).
   GIFs skip the cropper so they stay animated. Gives back a Blob plus a preview URL. */
window.Picker = (() => {
  let active = null;          // the picker that gets pasted images
  let modal = null;

  function buildModal() {
    modal = document.createElement('div');
    modal.className = 'crop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Crop image');
    modal.innerHTML = `
      <div class="crop-card">
        <p class="crop-t">Move and zoom</p>
        <div class="crop-stage"><canvas></canvas><div class="crop-mask"></div></div>
        <label class="crop-zoom"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom"></label>
        <div class="crop-acts"><button type="button" class="pill pill-white" data-x="cancel">Cancel</button><button type="button" class="pill pill-honey" data-x="ok">Use image</button></div>
      </div>`;
    document.body.appendChild(modal);
  }

  // crop an image into out width x height
  function cropper(img, ow, oh, round) {
    if (!modal) buildModal();
    return new Promise(resolve => {
      const stage = modal.querySelector('.crop-stage'), cv = modal.querySelector('canvas'), zoom = modal.querySelector('input');
      const mask = modal.querySelector('.crop-mask');
      const SW_ = Math.min(560, window.innerWidth - 64), SH = Math.round(SW_ * oh / ow);
      stage.style.width = SW_ + 'px'; stage.style.height = SH + 'px';
      mask.classList.toggle('round', !!round);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = SW_ * dpr; cv.height = SH * dpr; cv.style.width = SW_ + 'px'; cv.style.height = SH + 'px';
      const g = cv.getContext('2d');
      const base = Math.max(SW_ / img.width, SH / img.height);
      let z = 1, x = 0, y = 0;                 // offset of image centre from stage centre, in stage px
      zoom.value = 1;
      const clamp = () => {
        const w = img.width * base * z, h = img.height * base * z;
        x = Math.max(-(w - SW_) / 2, Math.min((w - SW_) / 2, x));
        y = Math.max(-(h - SH) / 2, Math.min((h - SH) / 2, y));
      };
      const draw = () => {
        clamp();
        const w = img.width * base * z, h = img.height * base * z;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, SW_, SH);
        g.drawImage(img, SW_ / 2 - w / 2 + x, SH / 2 - h / 2 + y, w, h);
      };
      draw();
      let drag = null;
      const down = e => { drag = { x: e.clientX, y: e.clientY, ox: x, oy: y }; stage.setPointerCapture(e.pointerId); };
      const move = e => { if (!drag) return; x = drag.ox + e.clientX - drag.x; y = drag.oy + e.clientY - drag.y; draw(); };
      const up = () => { drag = null; };
      const wheel = e => { e.preventDefault(); z = Math.max(1, Math.min(4, z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); zoom.value = z; draw(); };
      const zin = () => { z = +zoom.value; draw(); };
      const key = e => { if (e.key === 'Escape') finish(null); };
      stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move);
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      stage.addEventListener('wheel', wheel, { passive: false }); zoom.addEventListener('input', zin);
      document.addEventListener('keydown', key);
      const click = e => {
        const b = e.target.closest('[data-x]'); if (!b) return;
        if (b.dataset.x === 'cancel') return finish(null);
        // render the same framing at output size
        const out = document.createElement('canvas'); out.width = ow; out.height = oh;
        const k = ow / SW_, w = img.width * base * z * k, h = img.height * base * z * k;
        const og = out.getContext('2d');
        og.imageSmoothingQuality = 'high';
        og.drawImage(img, ow / 2 - w / 2 + x * k, oh / 2 - h / 2 + y * k, w, h);
        out.toBlob(bl => {
          if (bl && bl.size > 50) return finish(bl);
          out.toBlob(b2 => finish(b2), 'image/png');
        }, 'image/webp', 0.9);
      };
      modal.addEventListener('click', click);
      function finish(v) {
        stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move);
        stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up);
        stage.removeEventListener('wheel', wheel); zoom.removeEventListener('input', zin);
        document.removeEventListener('keydown', key); modal.removeEventListener('click', click);
        modal.classList.remove('on');
        resolve(v);
      }
      modal.classList.add('on');
      modal.querySelector('[data-x="ok"]').focus();
    });
  }

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => res({ im, url });
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that image')); };
      im.src = url;
    });
  }

  /* attach(el, opts): el is a .drop label that holds an <input type=file>.
     opts: { w, h, round, onChange(blob, previewUrl), maxMB } */
  function attach(el, opts) {
    const input = el.querySelector('input[type=file]');
    const maxMB = opts.maxMB || 3;
    const self = { el, opts, clear };
    async function take(file) {
      if (!file) return;
      if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return UI.toast('Use a PNG, JPG, WEBP or GIF');
      if (file.size > 15 * 1024 * 1024) return UI.toast('That image is over 15 MB');
      try {
        if (file.type === 'image/gif') {
          if (file.size > maxMB * 1024 * 1024) return UI.toast(`GIFs need to be under ${maxMB} MB`);
          return opts.onChange(file, URL.createObjectURL(file));
        }
        const { im, url } = await loadImage(file);
        const blob = await cropper(im, opts.w, opts.h, opts.round);
        URL.revokeObjectURL(url);
        if (blob) opts.onChange(blob, URL.createObjectURL(blob));
      } catch (e) { UI.toast(e.message || 'Could not use that image'); }
    }
    function clear() { input.value = ''; }
    input.addEventListener('change', () => { take(input.files[0]); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.remove('over'); }));
    el.addEventListener('drop', e => take(e.dataTransfer.files[0]));
    el.addEventListener('pointerenter', () => { active = self; });
    el.addEventListener('focusin', () => { active = self; });
    if (!active || opts.primary) active = self;
    self.take = take;
    return self;
  }

  // paste an image anywhere on the page (not while typing in a text field)
  document.addEventListener('paste', e => {
    if (!active) return;
    const t = e.target;
    const typing = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'file'));
    const item = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.kind === 'file' && /^image\//.test(i.type));
    if (!item) return;
    if (typing && !e.clipboardData.types.includes('Files')) return;
    e.preventDefault();
    active.take(item.getAsFile());
  });

  return { attach };
})();

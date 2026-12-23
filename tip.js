// Item tooltips on hover or keyboard focus, drawn from the Wowhead data the page already loads.

const KEEP = new Set(['TABLE', 'TBODY', 'TR', 'TD', 'TH', 'B', 'SPAN', 'BR', 'DIV']);
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'SVG', 'MATH']);

// Wowhead sends HTML. Only plain layout tags, colour classes and text are copied; links and other attributes are not.
function copyInto(to, from) {
  for (const n of from.childNodes) {
    if (n.nodeType === 3) to.append(n.data);
    if (n.nodeType !== 1 || SKIP.has(n.tagName.toUpperCase())) continue;
    let next = to;
    if (KEEP.has(n.tagName) || n.classList.length) {
      next = document.createElement(KEEP.has(n.tagName) ? n.tagName : 'span');
      const names = [...n.classList].filter(c => /^(q\d*|whtt-[\w-]+|indent)$/.test(c));
      if (names.length) next.className = names.join(' ');
      to.append(next);
    }
    copyInto(next, n);
  }
}

// lookup(element) gives { html, name, failed } and starts loading the item when it is missing.
export function tooltips(lookup) {
  const box = document.createElement('div');
  box.id = 'tip'; box.role = 'tooltip'; box.hidden = true;
  document.body.append(box);
  let on = null;

  function hide() {
    on?.removeAttribute('aria-describedby');
    on = null; box.hidden = true;
  }
  function render() {
    if (!on) return;
    if (!on.isConnected) return hide();
    const { html, name, failed } = lookup(on);
    box.replaceChildren();
    if (html) copyInto(box, new DOMParser().parseFromString(html, 'text/html').body);
    else {
      const title = document.createElement('b'), state = document.createElement('div');
      title.textContent = name; state.textContent = failed ? 'Details unavailable' : 'Loading...';
      box.append(title, state);
    }
    if (on.dataset.note) {
      const note = document.createElement('p');
      note.textContent = on.dataset.note;
      box.append(note);
    }
    box.hidden = false;
    // Beside the item, on whichever side has room, and always inside the window.
    const a = on.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, gap = 8;
    const wide = document.documentElement.clientWidth, high = innerHeight;
    const left = a.right + gap + w <= wide - gap ? a.right + gap : a.left - gap - w;
    const fits = left >= gap;
    const top = fits ? a.top : a.bottom + gap + h <= high ? a.bottom + gap : a.top - gap - h;
    box.style.left = (fits ? left : Math.max(gap, Math.min(a.left, wide - w - gap))) + 'px';
    box.style.top = Math.max(gap, Math.min(top, high - h - gap)) + 'px';
  }
  function show(el) {
    if (el === on) return;
    hide();
    if (!el) return;
    on = el; el.setAttribute('aria-describedby', 'tip');
    render();
  }

  const target = e => e.target.closest?.('[data-tip]') || null;
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') show(target(e)); });
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) show(target(e)); });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true });
  return { render, hide };
}

const projects = [
  { title: 'POV: You’re D2 Food', folder: 'food' },
  { title: 'One Flip Away', folder: 'comic' },
  { title: 'Plenty of Time', folder: 'sound' },
  { title: 'The Heist', folder: 'heist' },
];
const discs = [...document.querySelectorAll('.disc')];
const tray = document.querySelector('#tray');
const status = document.querySelector('#status');
const screen = document.querySelector('#screen');
const screenTitle = document.querySelector('#screen-title');
const screenBio = document.querySelector('#screen-bio');
const projectView = document.querySelector('#project-view');
const projectPreview = document.querySelector('#project-preview');

let drag = null;
let loaded = null;
let ejecting = false;

function update() {
  discs.forEach((disc, index) => {
    disc.disabled = loaded !== null;
    disc.classList.toggle('in-player', index === loaded);
  });
  const idle = loaded === null;
  tray.setAttribute('aria-disabled', String(idle));
  tray.tabIndex = idle ? -1 : 0;
  tray.classList.toggle('occupied', loaded !== null);
  tray.setAttribute('aria-label', loaded === null ? 'DVD player slot' : 'Eject DVD');

  const showingBio = loaded === null;
  screen.hidden = ejecting;
  screen.classList.toggle('bio', showingBio);
  screenTitle.hidden = !showingBio;
  screenBio.hidden = !showingBio;
  projectView.hidden = showingBio;
}

function insertDisc(index) {
  loaded = index;
  const project = projects[index];
  projectView.href = `${projectView.dataset.base}${project.folder}/index.html`;
  projectView.setAttribute('aria-label', `Open ${project.title} in a new tab`);
  projectView.title = `Open ${project.title}`;
  projectPreview.src = `${projectView.dataset.previews}preview-${project.folder}.webp`;
  status.textContent = `${project.title} preview is on the TV. Open the preview to visit the project, or select the slot to eject.`;
  update();
  tray.focus();
}

async function ejectDisc() {
  if (loaded === null || ejecting) return;

  const ejected = loaded;
  const disc = discs[ejected];
  const returnFocus = document.activeElement === tray;
  ejecting = true;
  screen.hidden = true;
  projectPreview.removeAttribute('src');
  status.textContent = 'Ejecting DVD…';

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await animateEjection(disc);
  }

  ejecting = false;
  loaded = null;
  status.textContent = `DVD 0${ejected + 1} is back on the shelf.`;
  update();
  if (returnFocus) disc.focus();
}

async function animateEjection(disc) {
  const image = disc.querySelector('img');
  const destination = image.getBoundingClientRect();
  const slot = tray.getBoundingClientRect();
  const flyingDisc = makeDiscPreview(image, destination.width);
  flyingDisc.style.left = `${destination.left}px`;
  flyingDisc.style.top = `${destination.top}px`;
  tray.classList.add('ejecting');

  // Animate from the slot to the disc's existing position on the shelf.
  const x = slot.left + (slot.width - destination.width) / 2 - destination.left;
  const y = slot.top + (slot.height - destination.height) / 2 - destination.top;
  const animation = flyingDisc.animate([
    { transform: `translate(${x}px, ${y}px) scale(.8, .08)`, opacity: 0 },
    { transform: `translate(${x}px, ${y + slot.height * .6}px) scale(.9, .36)`, opacity: 1, offset: .3 },
    { transform: `translate(${x * .85}px, ${y + slot.height}px) scale(.93, .68)`, offset: .46 },
    { transform: 'translate(0, 0) scale(1)' },
  ], { duration: 720, easing: 'ease-in-out' });

  try {
    await animation.finished;
  } finally {
    flyingDisc.remove();
    tray.classList.remove('ejecting');
  }
}

function makeDiscPreview(image, width) {
  const preview = image.cloneNode();
  preview.className = 'disc-in-flight';
  preview.setAttribute('aria-hidden', 'true');
  preview.style.width = `${width}px`;
  document.body.append(preview);
  return preview;
}

function isOverSlot({ clientX, clientY }) {
  const { left, right, top, bottom } = tray.getBoundingClientRect();
  return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
}

function moveDisc(event) {
  if (drag?.pointerId !== event.pointerId) return;

  if (!drag.preview) {
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (distance < 6) return;
    const image = drag.disc.querySelector('img');
    const { width, height } = image.getBoundingClientRect();
    drag.preview = makeDiscPreview(image, width);
    drag.width = width;
    drag.height = height;
    drag.disc.classList.add('dragging');
    tray.classList.add('ready');
  }

  drag.preview.style.left = `${event.clientX - drag.width / 2}px`;
  drag.preview.style.top = `${event.clientY - drag.height / 2}px`;
  tray.classList.toggle('over', isOverSlot(event));
}

function finishDrag(event) {
  if (drag?.pointerId !== event.pointerId) return;

  const { disc, index, preview } = drag;
  drag = null;
  preview?.remove();
  disc.classList.remove('dragging');
  tray.classList.remove('ready', 'over');
  if (preview && event.type === 'pointerup' && isOverSlot(event)) insertDisc(index);
}

discs.forEach((disc, index) => {
  disc.addEventListener('pointerdown', (event) => {
    if (loaded !== null || drag || event.button !== 0) return;
    event.preventDefault();
    drag = { disc, index, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
    disc.setPointerCapture(event.pointerId);
  });
  disc.addEventListener('lostpointercapture', finishDrag);
  disc.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (loaded === null && !drag) insertDisc(index);
  });
  disc.addEventListener('click', (event) => {
    // Keyboard and assistive technology activate native buttons without a pointer.
    if (event.detail === 0 && loaded === null && !drag) insertDisc(index);
  });
});

window.addEventListener('pointermove', moveDisc);
window.addEventListener('pointerup', finishDrag);
window.addEventListener('pointercancel', finishDrag);
tray.addEventListener('click', ejectDisc);
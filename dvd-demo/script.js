const projects = [
  { title: 'POV: You’re D2 Food', folder: 'food', note: 'This short film imagines lunch from the perspective of the food. After watching, you decide what to eat and what to throw away.' },
  { title: 'One Flip Away', folder: 'comic', note: 'Open a brochure and ask Layla for help. Each action reveals the next part of this interactive comic.' },
  { title: 'Plenty of Time', folder: 'sound', note: 'This interactive sound story follows the days before an exam. Typing, turning pages, and room sounds make the deadline feel closer.' },
  { title: 'The Heist', folder: 'heist', note: 'This branching film starts with a flashlight search against the clock. What you choose to investigate shapes the scenes you see.' },
];
const discs = [...document.querySelectorAll('.disc')];
const tray = document.querySelector('#tray');
const status = document.querySelector('#status');
const screen = document.querySelector('#screen');
const screenTitle = document.querySelector('#screen-title');
const screenBio = document.querySelector('#screen-bio');
const projectView = document.querySelector('#project-view');
const projectPreview = document.querySelector('#project-preview');

const projectNote = document.querySelector('#project-note');
const noteTitle = document.querySelector('#note-title');
const noteCopy = document.querySelector('#note-copy');
const noteAccessible = document.querySelector('#note-accessible');
let typing;

function showNote(project) {
  noteTitle.textContent = project.title;
  noteAccessible.textContent = project.note;
  projectNote.hidden = false;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    noteCopy.textContent = project.note;
    return;
  }

  let length = 0;
  typing = window.setInterval(() => {
    noteCopy.textContent = project.note.slice(0, ++length);
    if (length % 3 === 1 && !/\s/.test(project.note[length - 1])) playScreenSound(true);
    if (length === project.note.length) window.clearInterval(typing);
  }, 22);
}

function hideNote() {
  window.clearInterval(typing);
  projectNote.hidden = true;
  noteCopy.textContent = '';
}

let drag = null;
let loaded = null;
let ejecting = false;
let inserting = false;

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

let playerAudio;

async function playPlayerSound(insertingDisc) {
  try {
    playerAudio ??= new AudioContext();
    if (playerAudio.state === 'suspended') await playerAudio.resume();
    const time = playerAudio.currentTime;
    const duration = insertingDisc ? .035 : .075;
    const buffer = playerAudio.createBuffer(1, Math.ceil(playerAudio.sampleRate * duration), playerAudio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * Math.exp(-5 * i / samples.length);
    }

    const click = playerAudio.createBufferSource();
    const filter = playerAudio.createBiquadFilter();
    const volume = playerAudio.createGain();
    click.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = insertingDisc ? 1800 : 850;
    volume.gain.value = insertingDisc ? .21 : .31;
    click.connect(filter).connect(volume).connect(playerAudio.destination);
    click.start(time + (insertingDisc ? .23 : .1));

    if (insertingDisc) {
      const motor = playerAudio.createOscillator();
      const envelope = playerAudio.createGain();
      motor.type = 'triangle';
      motor.frequency.setValueAtTime(105, time + .26);
      motor.frequency.exponentialRampToValueAtTime(175, time + .43);
      envelope.gain.setValueAtTime(.0001, time + .26);
      envelope.gain.exponentialRampToValueAtTime(.044, time + .33);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + .59);
      motor.connect(envelope).connect(playerAudio.destination);
      motor.start(time + .26);
      motor.stop(time + .6);
    }
  } catch {
    // Audio availability should never interrupt the DVD interaction.
  }
}

function playScreenSound(typingKey) {
  if (playerAudio?.state !== 'running') return;

  const time = playerAudio.currentTime;
  const sound = playerAudio.createOscillator();
  const volume = playerAudio.createGain();
  const duration = typingKey ? .026 : .29;
  sound.type = typingKey ? 'triangle' : 'sine';
  sound.frequency.setValueAtTime(typingKey ? 460 + Math.random() * 180 : 95, time);
  sound.frequency.exponentialRampToValueAtTime(typingKey ? 160 : 210, time + duration);
  volume.gain.setValueAtTime(.0001, time);
  volume.gain.exponentialRampToValueAtTime(typingKey ? .047 : .082, time + (typingKey ? .003 : .035));
  volume.gain.exponentialRampToValueAtTime(.0001, time + duration);
  sound.connect(volume).connect(playerAudio.destination);
  sound.start(time);
  sound.stop(time + duration);

  if (!typingKey) {
    // A short burst of static marks the moment the TV picks up the picture.
    const length = Math.ceil(playerAudio.sampleRate * .16);
    const staticBuffer = playerAudio.createBuffer(1, length, playerAudio.sampleRate);
    const samples = staticBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      samples[i] = (Math.random() * 2 - 1) * Math.exp(-5 * i / length);
    }

    const staticSound = playerAudio.createBufferSource();
    const filter = playerAudio.createBiquadFilter();
    const staticVolume = playerAudio.createGain();
    staticSound.buffer = staticBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = 1500;
    staticVolume.gain.value = .18;
    staticSound.connect(filter).connect(staticVolume).connect(playerAudio.destination);
    staticSound.start(time);
  }
}

async function insertDisc(index, dropPoint) {
  if (loaded !== null || inserting) return;
  void playPlayerSound(true);

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    inserting = true;
    screen.classList.add('loading-disc');
    status.textContent = 'Loading DVD…';
    try {
      await animateInsertion(discs[index], dropPoint);
    } finally {
      screen.classList.remove('loading-disc');
      inserting = false;
    }
  }
  loaded = index;
  const project = projects[index];
  projectView.href = `${projectView.dataset.base}${project.folder}/index.html`;
  projectView.setAttribute('aria-label', `Open ${project.title} in a new tab`);
  projectView.title = `Open ${project.title}`;
  projectPreview.src = `${projectView.dataset.previews}preview-${project.folder}.webp`;
  status.textContent = `${project.title} preview is on the TV. Open the preview to visit the project, or select the slot to eject.`;
  update();
  playScreenSound(false);
  showNote(project);
  tray.focus();
}

async function animateInsertion(disc, dropPoint) {
  const image = disc.querySelector('img');
  const bounds = image.getBoundingClientRect();
  const slot = tray.getBoundingClientRect();
  const x = (dropPoint?.clientX ?? bounds.left + bounds.width / 2) - bounds.width / 2;
  const y = (dropPoint?.clientY ?? bounds.top + bounds.height / 2) - bounds.height / 2;
  const dx = slot.left + (slot.width - bounds.width) / 2 - x;
  const dy = slot.top + (slot.height - bounds.height) / 2 - y;
  const preview = makeDiscPreview(image, bounds.width);
  preview.style.left = `${x}px`;
  preview.style.top = `${y}px`;
  disc.classList.add('dragging');
  tray.classList.add('ready');

  try {
    await preview.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy + slot.height * .15}px) scale(.82, .34)`, opacity: 1, offset: .48 },
      { transform: `translate(${dx}px, ${dy}px) scale(.72, .04)`, opacity: 0, offset: .75 },
      { transform: `translate(${dx}px, ${dy}px) scale(.72, .04)`, opacity: 0 },
    ], { duration: 600, easing: 'ease-in-out' }).finished;
  } finally {
    preview.remove();
    disc.classList.remove('dragging');
    tray.classList.remove('ready');
  }
}

async function ejectDisc() {
  if (loaded === null || ejecting) return;
  void playPlayerSound(false);

  const ejected = loaded;
  const disc = discs[ejected];
  const returnFocus = document.activeElement === tray;
  ejecting = true;
  hideNote();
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
  if (preview && event.type === 'pointerup' && isOverSlot(event)) insertDisc(index, event);
}

discs.forEach((disc, index) => {
  disc.addEventListener('pointerdown', (event) => {
    if (loaded !== null || inserting || drag || event.button !== 0) return;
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

const crtLight = document.querySelector('.crt-light');
if (window.gsap && crtLight) {
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(crtLight, { yPercent: -65, opacity: .12 }, {
      yPercent: 65,
      opacity: .08,
      duration: 5,
      repeat: -1,
      repeatDelay: 1.2,
      ease: 'none',
    });
  });
}

const filters = document.querySelector('.filters');
const buttons = [...filters.querySelectorAll('button')];
const projects = [...document.querySelectorAll('.project')];
const status = document.querySelector('#filter-status');

filters.hidden = false;

// Keep the selected filter and the visible project list in sync.
filters.addEventListener('click', (event) => {
  const active = event.target.closest('button');
  if (!active || !filters.contains(active)) return;

  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button === active));
  });

  const medium = active.dataset.filter;
  projects.forEach((project) => {
    project.hidden = medium !== 'all' && project.dataset.medium !== medium;
  });

  const count = projects.filter((project) => !project.hidden).length;
  status.textContent = count === 1 ? '1 project shown.' : `${count} projects shown.`;
});

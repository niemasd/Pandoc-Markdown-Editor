import { initialize } from './app.js';

initialize().catch(error => {
  const root = document.querySelector('#app');
  if (!root) return;

  const main = document.createElement('main');
  main.className = 'fatal-error';

  const heading = document.createElement('h1');
  heading.textContent = 'Pandoc Markdown Editor could not start';

  const detail = document.createElement('p');
  detail.textContent = String(error?.message || error);

  const guidance = document.createElement('p');
  guidance.textContent = 'Browser storage or a required browser feature may be unavailable.';

  main.append(heading, detail, guidance);
  root.replaceChildren(main);
});

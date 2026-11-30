import { initialize } from './app.js';

initialize().catch(error => {
  const root = document.querySelector('#app');
  root.innerHTML = `<main class="fatal-error"><h1>Pandoc Markdown Editor could not start</h1><p>${String(error?.message || error)}</p><p>Browser storage or a required browser feature may be unavailable.</p></main>`;
});

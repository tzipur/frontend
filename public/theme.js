// Runs before the page is drawn, so a dark-mode user never sees a light flash.
// A file of its own, not inline in index.html: the CSP (vercel.json) allows no inline script.
if (localStorage.getItem('theme') === 'dark') {
  document.documentElement.classList.add('dark');
}

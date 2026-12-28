// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
// Light or dark, as picked in the settings, or as the phone has it. It runs before the page is drawn, so the wrong one never flashes.
// Needs: the class "light" in style.css. Gives: applyTheme().
const phoneIsLight = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  let picked = 'system';
  try { picked = JSON.parse(localStorage.getItem('theme')); } catch { /* nothing kept */ }
  const isLight = picked === 'light' || (picked !== 'dark' && phoneIsLight.matches), root = document.documentElement;
  root.classList.toggle('light', isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';
  for (const bar of document.querySelectorAll('meta[name=theme-color]')) bar.content = isLight ? '#ffffff' : '#000000';
}
// Opened from an iPhone's Home Screen: its status bar darkens the top of the page (style.css, .on-home).
document.documentElement.classList.toggle('on-home', navigator.standalone === true);
phoneIsLight.addEventListener('change', applyTheme);
applyTheme();

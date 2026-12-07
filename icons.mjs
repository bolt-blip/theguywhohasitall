// Brass line-art icons per category (24x24 viewBox, stroke = currentColor)
export const icons = {
  nerd: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="M7 9l2 1.5L7 12M11 12h4"/>',
  weapons: '<path d="M14.5 3.5l6 6-9 9-3.5.5.5-3.5z"/><path d="M5 19l-2 2M8.5 15.5l-3 3"/>',
  workshop: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  'bar-and-smoke': '<path d="M6 3h12l-1.5 9a4.5 4.5 0 0 1-9 0z"/><path d="M12 16.5V21M8 21h8"/><path d="M7.5 7.5h9"/>',
  'desk-and-edc': '<path d="M4 20l3-1L19 7l-2-2L5 17z"/><path d="M15 7l2 2"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  'garage-and-ride': '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l4-7h5l3 7M10 10L8.5 6H6M15 10l1-3h2"/>',
  outdoor: '<path d="M3 20l6.5-11L13 14l2.5-4L21 20z"/><path d="M9 4.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z"/>',
  oddities: '<circle cx="12" cy="12" r="8"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2"/><path d="M12 8v4l3 2"/>',
};
export const icon = (slug, size = 24, cls = '') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[slug] || icons.oddities}</svg>`;

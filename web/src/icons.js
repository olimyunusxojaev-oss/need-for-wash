// Собственный набор иконок Need for Wash, сетка 48
const P = {
  wash: '<path d="M7 33h34v-6l-6-2-6-8H17l-5 8-5 2z"/><circle cx="15" cy="34" r="4"/><circle cx="33" cy="34" r="4"/><path d="M12 5v5M20 3v7M28 5v5M36 3v7"/>',
  repair: '<path d="M30 7a9 9 0 0 0-8 12L7 34a4 4 0 0 0 6 6l15-15a9 9 0 0 0 12-10l-6 5-5-5 5-6a9 9 0 0 0-4-2z"/>',
  booking: '<path d="M8 11h32v29H8zM8 19h32M16 6v8M32 6v8"/><path d="m17 29 5 5 9-10"/>',
  reviews: '<path d="M6 8h36v25H22l-9 8v-8H6z"/><path d="m24 13 2.4 5 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6-4.2-3.8 5.6-.6z"/>',
  photos: '<path d="M5 14h9l4-6h12l4 6h9v26H5z"/><circle cx="24" cy="26" r="8"/>',
  contacts: '<path d="M24 43S9 29 9 19a15 15 0 0 1 30 0c0 10-15 24-15 24z"/><circle cx="24" cy="19" r="5"/>',
  chat: '<path d="M8 29v-6a16 16 0 0 1 32 0v6"/><path d="M5 27h7v11H5zM36 27h7v11h-7zM40 38c0 4-6 5-12 5"/>',
  complex: '<path d="M7 31h34v-6l-6-2-6-8H17l-5 8-5 2z"/><circle cx="15" cy="32" r="4"/><circle cx="33" cy="32" r="4"/><path d="M4 42h40M10 5l2 5M38 5l-2 5M24 3v6"/>',
  interior: '<path d="M15 6h10l3 18h9l3 8H18z"/><path d="M18 32v8M38 32v8M12 40h32"/>',
  polish: '<circle cx="24" cy="29" r="12"/><circle cx="24" cy="29" r="4"/><path d="M24 17V9h14M8 8l3 3M5 17h5M14 4v5"/>',
  engine: '<path d="M12 18h20l4 5h6v14h-6l-4 4H16l-4-5H6V24h6zM17 18v-6M27 18v-6M13 12h18"/>',
  diag: '<path d="M5 9h38v26H5zM16 42h16M24 35v7"/><path d="M10 23h7l4-8 5 14 4-6h8"/>',
  tyres: '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="9"/><path d="M24 15V6M32 20l8-4M29 31l5 8M19 31l-5 8M16 20l-8-4"/>',
  brakes: '<circle cx="22" cy="25" r="16"/><circle cx="22" cy="25" r="5"/><path d="M35 8c6 5 9 11 9 17s-3 12-9 17M22 14v2M22 34v2M11 25h2M31 25h2"/>',
  body: '<path d="M10 14h18v10H18l-3 18H7l3-18zM28 16h6v6h-6zM16 14V7h9v7"/><path d="M39 14l5-4M40 19h5M39 24l5 4"/>',
  optics: '<path d="M22 9c-10 0-16 6-16 15s6 15 16 15c3-9 3-21 0-30z"/><path d="M29 14h14M31 21h12M31 28h12M29 35h14"/>',
  suspension: '<path d="M14 6h20M14 42h20M24 6v5M24 37v5M15 14l18 5-18 5 18 5-18 5"/>',
};
export const icon = k => `<svg viewBox="0 0 48 48" aria-hidden="true">${P[k] ?? P.wash}</svg>`;

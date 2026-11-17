import QRCode from 'qrcode';

const BADGE = `
  <rect x="14.85" y="14.85" width="7.3" height="7.3" rx="1.8" fill="#c7d7d9"/>
  <rect x="16.75" y="16.75" width="3.5" height="3.5" rx="0.95" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="18.5" cy="18.5" r="0.88" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="19.82" cy="17.18" r="0.24" fill="#0d0d0d"/>
`;

export async function renderInstagramQr(url) {
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 0,
    width: 1024,
    color: { dark: '#0d0d0dff', light: '#00000000' },
  });
  return svg.replace('</svg>', `${BADGE}</svg>`);
}

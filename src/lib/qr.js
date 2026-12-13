import QRCode from 'qrcode';

/** Saves a high-resolution PNG of a QR code for `url` (good for printing at any size). */
export async function downloadQrPng(url, filename) {
  const data = await QRCode.toDataURL(url, { width: 1600, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#5a1d3a', light: '#ffffff' } });
  const a = document.createElement('a');
  a.href = data; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

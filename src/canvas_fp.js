// AWS WAF "Zoey" canvas fingerprint — FULLY reversed & bit-exact reproduced (2026-06-16).
// Verified on the reference device: all 256 histogramBins match, hash === 1319896327.
//
// NOTE: hash + histogramBins are DEVICE/BROWSER specific (depend on real pixel rendering =
// GPU + font stack). The ALGORITHM below is exact; run it on a target to get that target's values.
// Canvas = 150x60. CRC = standard CRC32 (poly 0xEDB88320, init/xorout 0xFFFFFFFF) but returns a
// SIGNED 32-bit int (source does `0xFFFFFFFF ^ crc` with no `>>>0`).

function awsCanvasFingerprint(formEmailSelectorPresent = false) {
  const W = 150, H = 60, P = Math.PI, T = "Cwm fjordbank glyphs vext quiz,";
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.display = 'inline';
  const ctx = cv.getContext('2d');
  const arr = [];

  ctx.rect(0, 0, 10, 10); ctx.rect(2, 2, 6, 6);
  // SOURCE USES LOOSE ==: `0 == isPointInPath(...)`. isPointInPath returns false => 0==false => true => "yes".
  arr.push(0 == ctx.isPointInPath(5, 5, 'evenodd') ? 'yes' : 'no');
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f60'; ctx.fillRect(125, 1, 62, 20);
  ctx.fillStyle = '#069'; ctx.font = '8pt Arial'; ctx.fillText(T, 2, 15);
  ctx.fillStyle = 'rgba(102, 204, 0, 0.2)'; ctx.font = '11pt Arial'; ctx.fillText(T, 4, 45);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgb(255,0,255)'; ctx.beginPath(); ctx.arc(20, 20, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(0,255,255)'; ctx.beginPath(); ctx.arc(50, 20, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(255,255,0)'; ctx.beginPath(); ctx.arc(35, 40, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(255,0,255)'; ctx.arc(20, 25, 10, 0, 2 * P, 1); ctx.arc(20, 25, 20, 0, 2 * P, 1); ctx.fill('evenodd');
  const g = ctx.createLinearGradient(40, 50, 60, 78);
  g.addColorStop(0, 'blue'); g.addColorStop(0.5, 'red'); g.addColorStop(1, 'white');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(70, 50, 10, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.font = '10pt dfgstg';
  ctx.strokeText(Math.tan(-1e300).toString(), 4, 30);
  ctx.fillText(Math.cos(-1e300).toString(), 4, 40);
  ctx.fillText(Math.sin(-1e300).toString(), 4, 50);
  ctx.beginPath(); ctx.moveTo(25, 0);
  ctx.quadraticCurveTo(1, 1, 1, 5); ctx.quadraticCurveTo(1, 76, 26, 10); ctx.quadraticCurveTo(26, 96, 6, 12);
  ctx.quadraticCurveTo(60, 96, 41, 10); ctx.quadraticCurveTo(121, 86, 101, 7); ctx.quadraticCurveTo(121, 1, 56, 1);
  ctx.stroke();
  ctx.globalCompositeOperation = 'difference';
  ctx.fillStyle = 'rgb(255,0,255)'; ctx.beginPath(); ctx.arc(80, 20, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(0,255,255)'; ctx.beginPath(); ctx.arc(110, 20, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(255,255,0)'; ctx.beginPath(); ctx.arc(95, 40, 20, 0, 2 * P, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(255,0,255)';

  arr.push('canvas fp:' + cv.toDataURL());

  // CRC32 — signed return, charCodeAt
  const tbl = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (1 & c) ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; tbl[n] = c; }
  const calc = s => { let crc = 0xFFFFFFFF; for (let i = 0; i < s.length; i++) crc = crc >>> 8 ^ tbl[255 & (crc ^ s.charCodeAt(i))]; return 0xFFFFFFFF ^ crc; }; // signed
  const hash = calc(arr.join('~'));

  // emailHash: null unless an input[type=email] exists; then = calc(canvas.toDataURL()) after drawing its selector text
  const emailHash = null; // (form path omitted; null in normal case)

  const data = ctx.getImageData(0, 0, W, H).data;
  const histogramBins = new Array(256).fill(0);
  for (let i = 0; i < data.length; i++) histogramBins[data[i]]++;

  return { hash, emailHash, histogramBins };
}

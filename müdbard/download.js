// The Download button in the navbar, for the Mac app. It shows on Macs only, and inside the app only when a newer app is out.
// After building a new app: put its files in a release of design-tools called mudbard-mac-<version>, then raise VERSION here.
const VERSION = '1.0.3', FILES = `https://github.com/WaFu1029/design-tools/releases/download/mudbard-mac-${VERSION}/`;
const $ = id => document.getElementById(id);
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/** Puts the button in the navbar if there is something for this computer. `open` shows the window behind it. */
export async function offerApp(open) {
  const mine = window.mudbardApp?.version;
  if (mine ? !newer(VERSION, mine) : !/^Mac/.test(navigator.platform) || navigator.maxTouchPoints > 1) return; // an iPad says it is a Mac
  if (mine) { $('download').textContent = 'Update'; $('macTitle').textContent = 'Update Müdbard'; $('macWhy').textContent = `This is version ${mine}, and ${VERSION} is out. Quit Müdbard before you drag the new one onto Applications, and replace the old one. Your boards and sign-in stay.`; }
  $('macApple').href = FILES + 'Mudbard-Apple-silicon.dmg'; $('macIntel').href = FILES + 'Mudbard-Intel.dmg';
  $('download').onclick = open; $('download').hidden = false;
  // Only Chrome and its relatives say which chip it is. Safari never does, and most Macs have Apple's.
  const chip = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']).catch(() => null);
  if (chip?.architecture === 'x86') $('macApple').before($('macIntel'));
}

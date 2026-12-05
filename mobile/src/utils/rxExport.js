/** Print, share (WhatsApp, email, ...) and save a prescription as PDF. */
import { Directory, File } from 'expo-file-system';
import { rxHtml } from '../services/rxApi';

const MISSING = 'PDF support is not installed. Run: npx expo install expo-print expo-sharing';

function loadModules() {
  // Required inside try so the app still builds before the packages are installed
  let Print = null;
  let Sharing = null;
  try { Print = require('expo-print'); } catch { /* not installed */ }
  try { Sharing = require('expo-sharing'); } catch { /* not installed */ }
  if (!Print || !Sharing) throw new Error(MISSING);
  return { Print, Sharing };
}

async function makePdf(rx) {
  const { Print } = loadModules();
  const { uri } = await Print.printToFileAsync({ html: await rxHtml(rx.id) });
  return uri;
}

export async function printRx(rx) {
  const { Print } = loadModules();
  await Print.printAsync({ html: await rxHtml(rx.id) });
}

export async function shareRx(rx) {
  const { Sharing } = loadModules();
  await Sharing.shareAsync(await makePdf(rx), {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Prescription ${rx.rx_number}`,
  });
}

/** Lets the user pick a folder and writes the PDF there. */
export async function downloadRx(rx) {
  const bytes = await new File(await makePdf(rx)).bytes();
  const folder = await Directory.pickDirectoryAsync();
  const target = folder.createFile(`${rx.rx_number}-${Date.now()}.pdf`, 'application/pdf');
  target.write(bytes);
}

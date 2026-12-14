'use client';

/** Print a prescription, or save it as a PDF file. */
import type { DigitalRx } from '@/types';
import { rxHtml } from './rxApi';
import { htmlToPdf, loadFrame } from './rxPdf';

/** Opens the print dialog from a hidden frame, so no pop-up window is needed. */
export async function printRxDocument(rx: DigitalRx): Promise<void> {
  const frame = await loadFrame(await rxHtml(rx.id), 800);
  const view = frame.contentWindow;
  if (!view) {
    frame.remove();
    throw new Error('Could not open print view.');
  }
  view.onafterprint = () => frame.remove();
  view.focus();
  view.print();
  setTimeout(() => frame.remove(), 5 * 60_000); // if the browser never reports "after print"
}

export async function downloadRxPdf(rx: DigitalRx): Promise<void> {
  const blob = await htmlToPdf(await rxHtml(rx.id));
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${rx.rx_number || 'prescription'}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

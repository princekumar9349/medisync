'use client';

import type { DigitalRx } from '@/types';
import { rxHtml } from './rxApi';

export async function printRxDocument(rx: DigitalRx): Promise<void> {
  const html = await rxHtml(rx.id);
  const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=900,height=1000');
  if (!printWindow) {
    throw new Error('Pop-up blocked. Please allow pop-ups to print or save as PDF.');
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    try {
      printWindow.print();
    } catch {
      // ignore if user closed window
    }
  }, 350);
}

export async function downloadRxHtml(rx: DigitalRx): Promise<void> {
  const html = await rxHtml(rx.id);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${rx.rx_number || 'prescription'}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

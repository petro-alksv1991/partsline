import type { RepairOrderWithParts } from '@/types/repair-order.type';
import { PriceUtils } from '@/utils/common/price.utils';

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildCompletedWorkPrintHtml(
  order: RepairOrderWithParts,
  totalAmount: number,
) {
  const partsRows =
    order.parts.length === 0
      ? '<tr><td colspan="3">Запчастин немає</td></tr>'
      : order.parts
          .map(
            (part) => `
        <tr>
          <td>${escapeHtml(part.title)}</td>
          <td class="num">${escapeHtml(
            PriceUtils.formatPrice(
              PriceUtils.convertDecimalToNumber(part.price),
            ),
          )}</td>
          <td class="num">${part.qty}</td>
        </tr>`,
          )
          .join('');

  const totalRow =
    order.parts.length > 0
      ? `<tr class="total-row">
          <td colspan="2">Загальна сума</td>
          <td class="num">${escapeHtml(PriceUtils.formatPrice(totalAmount))}</td>
        </tr>`
      : '';

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="utf-8" />
  <title>Кошторис</title>
  <style>
    @page { margin: 15mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: #000;
    }
    .details { margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid #ccc; }
    .detail-row {
      display: grid;
      grid-template-columns: 10rem 1fr;
      gap: 0.25rem 1rem;
      margin-bottom: 0.5rem;
    }
    .detail-label { color: #444; }
    .detail-value { font-weight: 500; white-space: pre-wrap; }
    h2 { margin: 0 0 0.75rem; font-size: 1rem; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ccc; padding: 0.45rem 0.6rem; text-align: left; }
    th { background: #f5f5f5; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row td { font-weight: 600; background: #fafafa; }
  </style>
</head>
<body>
  <div class="details">
    <div class="detail-row">
      <span class="detail-label">Номер авто</span>
      <span class="detail-value">${escapeHtml(order.carNumber)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Клієнт</span>
      <span class="detail-value">${escapeHtml(order.name)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Контакти</span>
      <span class="detail-value">${escapeHtml(order.phone)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Коментарі</span>
      <span class="detail-value">${escapeHtml(order.comment?.trim() || '—')}</span>
    </div>
  </div>
  <h2>Запчастини</h2>
  <table>
    <thead>
      <tr>
        <th>Назва</th>
        <th class="num">Ціна</th>
        <th class="num">К-сть</th>
      </tr>
    </thead>
    <tbody>
      ${partsRows}
      ${totalRow}
    </tbody>
  </table>
</body>
</html>`;
}

export function printCompletedWork(
  order: RepairOrderWithParts,
  totalAmount: number,
) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    border: 'none',
    visibility: 'hidden',
  });
  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const doc = frameWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(buildCompletedWorkPrintHtml(order, totalAmount));
  doc.close();

  const cleanup = () => {
    iframe.remove();
    frameWindow?.removeEventListener('afterprint', cleanup);
  };

  frameWindow?.addEventListener('afterprint', cleanup);
  frameWindow?.focus();
  frameWindow?.print();

  setTimeout(cleanup, 60_000);
}

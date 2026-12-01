const { Op } = require('sequelize');
const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');
const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');

const { Account, Transaction, User, Beneficiary } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const COLORS = { ink: '#12211E', teal: '#0F2F2B', brass: '#C9A24B', cream: '#FAF7F0', muted: '#5B6B66', line: '#E2DCCB', credit: '#1B7F5A' };

const money = (value) => Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isoDate = (value) => new Date(value).toISOString().slice(0, 10);
const niceDate = (value) =>
  new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

function defaultRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now);
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

async function build(userId, { account_id, from, to }) {
  if (!UUID_PATTERN.test(String(account_id))) throw new ApiError(404, 'Account not found');

  const account = await Account.findOne({
    where: { id: account_id, user_id: userId },
    include: [{ model: User, attributes: ['name', 'email'] }],
  });
  if (!account) throw new ApiError(404, 'Account not found');

  const fallback = defaultRange();
  const start = from ? new Date(from) : fallback.from;
  const end = to ? new Date(to) : fallback.to;
  end.setHours(23, 59, 59, 999);
  if (start > end) throw new ApiError(400, 'Start date must be before end date');

  const rows = await Transaction.findAll({
    where: { account_id: account.id, createdAt: { [Op.between]: [start, end] } },
    include: [{ model: Beneficiary, attributes: ['id', 'name', 'nickname'], required: false }],
    order: [['createdAt', 'ASC'], ['id', 'ASC']],
  });

  let totalCredit = 0;
  let totalDebit = 0;
  for (const row of rows) {
    const amount = Number(row.amount);
    if (row.type === 'credit') totalCredit += amount;
    else totalDebit += amount;
  }
  totalCredit = round2(totalCredit);
  totalDebit = round2(totalDebit);

  const closing = round2(account.balance);
  const opening = round2(closing - (totalCredit - totalDebit));

  let running = opening;
  const items = rows.map((row) => {
    const amount = Number(row.amount);
    running = round2(running + (row.type === 'credit' ? amount : -amount));
    return {
      id: row.id,
      date: isoDate(row.createdAt),
      description: row.description || '—',
      category: row.category,
      type: row.type,
      amount,
      balance: running,
      beneficiary: row.Beneficiary ? row.Beneficiary.nickname || row.Beneficiary.name : null,
    };
  });

  return {
    account: {
      id: account.id,
      number: account.account_number,
      type: account.account_type,
      holder: account.User ? account.User.name : '',
    },
    period: { from: start, to: end },
    generated_at: new Date(),
    items,
    summary: {
      opening_balance: opening,
      total_credit: totalCredit,
      total_debit: totalDebit,
      closing_balance: closing,
      count: items.length,
    },
  };
}

function toCsv(statement) {
  const fields = [
    { label: 'Date', value: 'date' },
    { label: 'Description', value: 'description' },
    { label: 'Category', value: 'category' },
    { label: 'Type', value: (row) => (row.type === 'credit' ? 'Credit' : 'Debit') },
    { label: 'Amount (INR)', value: (row) => row.amount.toFixed(2) },
    { label: 'Balance (INR)', value: (row) => row.balance.toFixed(2) },
  ];
  const parser = new Parser({ fields });
  const body = parser.parse(statement.items);
  const header = [
    `Account Statement`,
    `Account holder,${statement.account.holder}`,
    `Account number,${statement.account.number}`,
    `Period,${isoDate(statement.period.from)} to ${isoDate(statement.period.to)}`,
    `Opening balance (INR),${statement.summary.opening_balance.toFixed(2)}`,
    `Total credits (INR),${statement.summary.total_credit.toFixed(2)}`,
    `Total debits (INR),${statement.summary.total_debit.toFixed(2)}`,
    `Closing balance (INR),${statement.summary.closing_balance.toFixed(2)}`,
    '',
  ].join('\n');
  return `${header}\n${body}\n`;
}

function streamPdf(statement, res) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 40, bottom: 40, left: 40, right: 40 },
    bufferPages: true,
  });
  doc.pipe(res);

  const left = 40;
  const right = 555;
  const width = right - left;

  doc.fillColor(COLORS.teal).font('Helvetica-Bold').fontSize(20).text('BFSI DEMO BANK', left, 40);
  doc.fillColor(COLORS.brass).font('Helvetica').fontSize(8.5).text('SIMULATED BANKING — NOT A REAL BANK', left, 64);
  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(15).text('Account Statement', left, 44, { align: 'right', width });
  doc.moveTo(left, 82).lineTo(right, 82).lineWidth(2).strokeColor(COLORS.brass).stroke();

  doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.ink).text(statement.account.holder, left, 94);
  doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted);
  doc.text(`A/C ${statement.account.number}  •  ${statement.account.type}`, left, 110);
  doc.text(`Period: ${niceDate(statement.period.from)} to ${niceDate(statement.period.to)}`, left, 124);
  doc.text(`Generated: ${niceDate(statement.generated_at)}`, left, 138);

  const boxes = [
    ['OPENING', statement.summary.opening_balance],
    ['TOTAL CREDITS', statement.summary.total_credit],
    ['TOTAL DEBITS', statement.summary.total_debit],
    ['CLOSING', statement.summary.closing_balance],
  ];
  const gap = 10;
  const boxWidth = (width - gap * 3) / 4;
  let boxX = left;
  const boxY = 162;
  for (const [label, value] of boxes) {
    doc.roundedRect(boxX, boxY, boxWidth, 46, 5).fillAndStroke(COLORS.cream, COLORS.line);
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(7.5).text(label, boxX + 9, boxY + 9);
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(11).text(`INR ${money(value)}`, boxX + 9, boxY + 23, { width: boxWidth - 18 });
    boxX += boxWidth + gap;
  }

  const cols = [
    { label: 'DATE', x: left, w: 55 },
    { label: 'DESCRIPTION', x: left + 55, w: 195 },
    { label: 'CATEGORY', x: left + 250, w: 80 },
    { label: 'AMOUNT (INR)', x: left + 330, w: 100, align: 'right' },
    { label: 'BALANCE (INR)', x: left + 430, w: 85, align: 'right' },
  ];

  let y = 224;
  const drawHeader = () => {
    doc.rect(left, y, width, 22).fill(COLORS.teal);
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.8);
    for (const col of cols) doc.text(col.label, col.x + 5, y + 7.5, { width: col.w - 10, align: col.align || 'left' });
    y += 22;
  };
  drawHeader();

  doc.font('Helvetica').fontSize(8.5);
  statement.items.forEach((row, index) => {
    if (y > 752) {
      doc.addPage();
      y = 44;
      drawHeader();
      doc.font('Helvetica').fontSize(8.5);
    }
    if (index % 2 === 0) doc.rect(left, y, width, 20).fill(COLORS.cream);
    doc.fillColor(COLORS.ink).text(row.date, cols[0].x + 5, y + 6, { width: cols[0].w - 10, lineBreak: false });
    doc.fillColor(COLORS.ink).text(String(row.description), cols[1].x + 5, y + 6, {
      width: cols[1].w - 10,
      lineBreak: false,
      ellipsis: true,
    });
    doc.fillColor(COLORS.muted).text(row.category, cols[2].x + 5, y + 6, { width: cols[2].w - 10, lineBreak: false });
    doc
      .fillColor(row.type === 'credit' ? COLORS.credit : COLORS.ink)
      .text(`${row.type === 'credit' ? '+' : '-'} ${money(row.amount)}`, cols[3].x + 5, y + 6, {
        width: cols[3].w - 10,
        align: 'right',
        lineBreak: false,
      });
    doc.fillColor(COLORS.ink).text(money(row.balance), cols[4].x + 5, y + 6, {
      width: cols[4].w - 10,
      align: 'right',
      lineBreak: false,
    });
    y += 20;
  });

  if (!statement.items.length) {
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(9).text('No transactions in this period.', left, y + 12);
    y += 28;
  }

  doc.moveTo(left, y + 8).lineTo(right, y + 8).lineWidth(1).strokeColor(COLORS.line).stroke();
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8).text(
    `${statement.summary.count} transaction(s) • Closing balance INR ${money(statement.summary.closing_balance)}`,
    left,
    y + 16,
    { width, align: 'right' }
  );

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    doc.fillColor(COLORS.muted).font('Helvetica').fontSize(7.5).text(`Page ${i + 1} of ${range.count}`, left, 800, {
      width,
      align: 'center',
    });
  }

  doc.end();
}

module.exports = { build, toCsv, streamPdf };

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { QueryTypes } = require('sequelize');
const models = require('../src/models');
const { categorize } = require('../src/services/categorization.service');
const { sha256 } = require('../src/utils/crypto');

const {
  sequelize,
  User,
  Account,
  Beneficiary,
  Transaction,
  Notification,
  KycSubmission,
  AmlAlert,
  ScheduledTransfer,
  Split,
  SplitShare,
} = models;

const DEMO_PASSWORD = 'Demo@12345';
const SEED_EMAILS = ['prakash@demo.in', 'neha@demo.in', 'compliance@demo.in', 'rohan@demo.in'];
const force = process.argv.includes('--force');

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (list) => list[rand(0, list.length - 1)];

const EXPENSES = [
  { description: 'Swiggy order', min: 240, max: 720 },
  { description: 'Zomato dinner', min: 320, max: 850 },
  { description: 'Blinkit groceries', min: 450, max: 1200 },
  { description: 'Uber ride', min: 120, max: 480 },
  { description: 'Ola cab', min: 100, max: 420 },
  { description: 'Amazon purchase', min: 399, max: 2400 },
  { description: 'Flipkart order', min: 499, max: 3200 },
  { description: 'Myntra order', min: 700, max: 2500 },
  { description: 'Jio recharge', min: 239, max: 799 },
  { description: 'Airtel postpaid bill', min: 499, max: 999 },
  { description: 'Electricity bill payment', min: 850, max: 2100 },
  { description: 'Netflix subscription', min: 649, max: 649 },
  { description: 'Spotify premium', min: 119, max: 119 },
  { description: 'BookMyShow tickets', min: 300, max: 900 },
  { description: 'Apollo Pharmacy', min: 150, max: 800 },
  { description: 'cult fitness membership', min: 1500, max: 1500 },
  { description: 'UPI payment to Sharma ji', min: 200, max: 600 },
];

function atDaysAgo(days, hour) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour ?? rand(8, 22), rand(0, 59), rand(0, 59), 0);
  return date;
}

function monthStart(offset) {
  const date = new Date();
  date.setDate(1);
  date.setHours(9, 15, 0, 0);
  date.setMonth(date.getMonth() - offset);
  return date;
}

function row(accountId, type, amount, description, date) {
  return {
    account_id: accountId,
    type,
    amount: Number(amount.toFixed(2)),
    category: categorize(description),
    description,
    status: 'success',
    created_at: date,
    updated_at: date,
  };
}

function buildStatement(accountId, { salary, salaryDescription }) {
  const rows = [];

  for (let month = 0; month < 3; month += 1) {
    const salaryDate = monthStart(month);
    if (Date.now() - salaryDate.getTime() > 60 * 86400000) continue;
    rows.push(row(accountId, 'credit', salary, salaryDescription, salaryDate));

    const rentDate = new Date(salaryDate);
    rentDate.setDate(3);
    rentDate.setHours(10, 5, 0, 0);
    rows.push(row(accountId, 'debit', 18000, 'Rent payment to landlord', rentDate));
  }

  for (let day = 60; day >= 0; day -= 1) {
    if (Math.random() < 0.55) {
      const expense = pick(EXPENSES);
      const amount = rand(expense.min, expense.max);
      rows.push(row(accountId, 'debit', amount, expense.description, atDaysAgo(day)));
    }
    if (Math.random() < 0.12) {
      const expense = pick(EXPENSES);
      const amount = rand(expense.min, expense.max);
      rows.push(row(accountId, 'debit', amount, expense.description, atDaysAgo(day)));
    }
  }

  return rows;
}

async function main() {
  await sequelize.authenticate();
  await sequelize.sync();

  const existing = await User.findOne({ where: { email: SEED_EMAILS[0] } });
  if (existing && !force) {
    console.log('Seed data already present. Use "npm run db:seed -- --force" to reset it.');
    await sequelize.close();
    return;
  }
  if (existing && force) {
    await User.destroy({ where: { email: SEED_EMAILS } });
    console.log('Removed previous seed users (cascade) — recreating.');
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const prakash = await User.create({
    name: 'Prakash Kumar',
    email: 'prakash@demo.in',
    password_hash: passwordHash,
    phone: '9876500001',
    role: 'customer',
    kyc_status: 'verified',
  });
  const neha = await User.create({
    name: 'Neha Verma',
    email: 'neha@demo.in',
    password_hash: passwordHash,
    phone: '9876500002',
    role: 'customer',
    kyc_status: 'verified',
  });
  const riya = await User.create({
    name: 'Riya Sharma',
    email: 'compliance@demo.in',
    password_hash: passwordHash,
    phone: '9876500003',
    role: 'compliance',
    kyc_status: 'verified',
  });
  const rohan = await User.create({
    name: 'Rohan Mehta',
    email: 'rohan@demo.in',
    password_hash: passwordHash,
    phone: '9876500004',
    role: 'customer',
    kyc_status: 'pending',
  });

  const prakashAccount = await Account.create({
    user_id: prakash.id,
    account_number: '442100000001',
    account_type: 'savings',
    balance: 0,
  });
  const nehaAccount = await Account.create({
    user_id: neha.id,
    account_number: '442100000002',
    account_type: 'savings',
    balance: 0,
  });
  const rohanAccount = await Account.create({
    user_id: rohan.id,
    account_number: '442100000003',
    account_type: 'savings',
    balance: 0,
  });

  const beneficiaryRows = await Beneficiary.bulkCreate(
    [
      { user_id: prakash.id, name: 'Neha Verma', account_number: nehaAccount.account_number, nickname: 'Neha' },
      { user_id: prakash.id, name: 'Rahul Sharma', account_number: '551200000123', nickname: 'Rahul' },
    ],
    { returning: true }
  );
  const rahulBeneficiary = beneficiaryRows.find((rowItem) => rowItem.name === 'Rahul Sharma');

  await sequelize.query(
    "UPDATE beneficiaries SET created_at = NOW() - INTERVAL '40 days', updated_at = NOW() - INTERVAL '40 days'"
  );

  const rows = [
    ...buildStatement(prakashAccount.id, {
      salary: 85000,
      salaryDescription: 'Salary credit — Acme Corp',
    }),
    // deliberate demo rows for transfer + split + Others categories
    row(prakashAccount.id, 'debit', 2000, 'Transfer to Neha Verma', atDaysAgo(12, 18)),
    row(prakashAccount.id, 'credit', 500, "Split settlement — Rahul's share", atDaysAgo(8, 20)),
    row(prakashAccount.id, 'credit', 750, "Split settlement — Neha's share", atDaysAgo(15, 21)),
    row(prakashAccount.id, 'credit', 320, "Split settlement — Arjun's share", atDaysAgo(21, 19)),
    row(prakashAccount.id, 'debit', 62000, 'Transfer to Rahul Sharma', atDaysAgo(3, 15)),
    ...buildStatement(nehaAccount.id, {
      salary: 95000,
      salaryDescription: 'Salary credit — Initech Labs',
    }),
    ...buildStatement(rohanAccount.id, {
      salary: 42000,
      salaryDescription: 'Salary credit — Pixel Works',
    }),
  ];

  const created = await Transaction.bulkCreate(rows, { returning: true });

  // Force the historical timestamps regardless of Sequelize defaults.
  await Promise.all(
    created.map((tx, index) =>
      sequelize.query(
        'UPDATE transactions SET created_at = :date, updated_at = :date WHERE id = :id',
        { replacements: { date: rows[index].created_at, id: tx.id } }
      )
    )
  );

  const totals = await sequelize.query(
    `SELECT account_id, SUM(CASE WHEN type = 'credit' THEN amount ELSE -amount END) AS net
     FROM transactions GROUP BY account_id`,
    { type: QueryTypes.SELECT }
  );
  for (const total of totals) {
    await Account.update(
      { balance: Number(Number(total.net).toFixed(2)) },
      { where: { id: total.account_id } }
    );
  }

  const [{ min, max }] = await sequelize.query(
    'SELECT MIN(created_at) AS min, MAX(created_at) AS max FROM transactions',
    { type: QueryTypes.SELECT }
  );

  // Demo data for KYC, AML and scheduled-transfers
  const bigTransfer = await Transaction.findOne({
    where: { account_id: prakashAccount.id, description: 'Transfer to Rahul Sharma' },
  });

  await KycSubmission.create({
    user_id: rohan.id,
    full_name: 'Rohan Mehta',
    document_type: 'aadhaar',
    document_number_last4: '4321',
    document_number_hash: sha256('123456784321'),
    status: 'pending',
  });

  if (bigTransfer) {
    await AmlAlert.create({
      user_id: prakash.id,
      transaction_id: bigTransfer.id,
      rule: 'large_transaction',
      severity: 'high',
      description: 'A single debit of ₹62,000 meets the ₹50,000 reporting threshold',
      details: { amount: 62000, threshold: 50000, transaction_id: bigTransfer.id },
    });
  }

  await ScheduledTransfer.create({
    user_id: prakash.id,
    from_account_id: prakashAccount.id,
    beneficiary_id: rahulBeneficiary ? rahulBeneficiary.id : null,
    to_account_number: '551200000123',
    to_name: 'Rahul Sharma',
    amount: 18000,
    note: 'Monthly rent',
    frequency: 'monthly',
    next_run_at: new Date(Date.now() + 5 * 864e5),
    status: 'active',
  });

  // Sample split-wise entry on Prakash's ₹2,000 dinner debit to Neha
  const nehaTransfer = await Transaction.findOne({
    where: { account_id: prakashAccount.id, description: 'Transfer to Neha Verma' },
  });
  let sampleSplitToken = null;
  if (nehaTransfer) {
    sampleSplitToken = crypto.randomBytes(24).toString('hex');
    const sampleSplit = await Split.create({
      transaction_id: nehaTransfer.id,
      owner_user_id: prakash.id,
      title: 'Dinner at Toit',
      note: 'Dinner split with Neha and Arjun',
      total_amount: 2000,
      owner_share: 666.66,
      status: 'open',
      public_token: sampleSplitToken,
    });

    await SplitShare.bulkCreate([
      {
        split_id: sampleSplit.id,
        user_id: neha.id,
        contact_name: neha.name,
        contact_email: neha.email,
        amount: 666.67,
        status: 'marked_paid',
        marked_paid_at: atDaysAgo(11, 20),
      },
      {
        split_id: sampleSplit.id,
        user_id: null,
        contact_name: 'Arjun Mehta',
        contact_email: 'arjun@example.com',
        amount: 666.67,
        status: 'pending',
      },
    ]);

    await Notification.create({
      user_id: neha.id,
      type: 'split',
      title: 'Split request received',
      body: 'Prakash Kumar added you to "Dinner at Toit". Your share is ₹666.67.',
      is_read: false,
    });
  }

  await Notification.bulkCreate([
    {
      user_id: prakash.id,
      type: 'system',
      title: 'Welcome to BFSI Demo Bank',
      body: 'Your demo account is ready. Explore transfers, split-wise and spending insights.',
      is_read: true,
    },
    {
      user_id: prakash.id,
      type: 'security',
      title: 'New device sign-in verified',
      body: 'A sign-in from a new device was verified using email OTP.',
      is_read: false,
    },
    {
      user_id: prakash.id,
      type: 'split',
      title: 'Split settlement received',
      body: 'Rahul marked his share of the dinner split as paid.',
      is_read: false,
    },
    {
      user_id: rohan.id,
      type: 'security',
      title: 'KYC under review',
      body: 'Your identity documents are being reviewed by our compliance team.',
      is_read: false,
    },
  ]);

  const accounts = await Account.findAll({ order: [['account_number', 'ASC']] });

  console.log('');
  console.log('Seed complete.');
  console.log('Users:        4 (3 customers + 1 compliance)');
  console.log(`Transactions: ${created.length} rows`);
  console.log(`Date range:   ${new Date(min).toDateString()} -> ${new Date(max).toDateString()}`);
  console.log('');
  console.log('Accounts:');
  for (const account of accounts) {
    console.log(`  ${account.account_number}  ${account.account_type}  balance ₹${Number(account.balance).toLocaleString('en-IN')}`);
  }
  console.log('');
  console.log('Login credentials (all users):');
  console.log(`  prakash@demo.in     / ${DEMO_PASSWORD}   (customer)`);
  console.log(`  neha@demo.in        / ${DEMO_PASSWORD}   (customer)`);
  console.log(`  rohan@demo.in       / ${DEMO_PASSWORD}   (customer, KYC pending)`);
  console.log(`  compliance@demo.in  / ${DEMO_PASSWORD}   (compliance)`);
  console.log('');
  if (sampleSplitToken) {
    const appUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
    console.log('Split-wise sample (public read-only link):');
    console.log(`  ${appUrl}/split/${sampleSplitToken}`);
    console.log('');
  }
  console.log('OTP will be printed in the server console in dev mode.');

  await sequelize.close();
}

main().catch(async (err) => {
  console.error('Seed failed:', err.message);
  try {
    await sequelize.close();
  } catch {}
  process.exitCode = 1;
});

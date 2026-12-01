const RULES = [
  {
    category: 'Split Settlement',
    keywords: ['split settlement', 'split:'],
  },
  {
    category: 'Income',
    keywords: ['salary', 'payroll', 'interest credit', 'refund'],
  },
  {
    category: 'Housing',
    keywords: ['rent', 'landlord', 'maintenance', 'society', 'nobroker'],
  },
  {
    category: 'Food',
    keywords: ['swiggy', 'zomato', 'dominos', 'mcdonald', 'kfc', 'blinkit', 'zepto', 'bigbasket', 'restaurant', 'cafe'],
  },
  {
    category: 'Transport',
    keywords: ['uber', 'ola', 'rapido', 'irctc', 'metro card', 'fuel', 'petrol', 'fastag', 'parking'],
  },
  {
    category: 'Shopping',
    keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'decathlon', 'croma', 'ikea'],
  },
  {
    category: 'Bills',
    keywords: ['electricity', 'water bill', 'gas bill', 'jio', 'airtel', 'broadband', 'dth', 'postpaid', 'recharge'],
  },
  {
    category: 'Entertainment',
    keywords: ['netflix', 'prime video', 'hotstar', 'spotify', 'bookmyshow', 'pvr', 'inox', 'youtube premium'],
  },
  {
    category: 'Health',
    keywords: ['pharmacy', 'apollo', 'medplus', 'hospital', 'clinic', 'doctor', '1mg', 'practo', 'cult fitness', 'gym'],
  },
  {
    category: 'Transfer',
    keywords: ['transfer to', 'transfer from', 'sent to', 'received from'],
  },
];

const CATEGORIES = [
  'Food',
  'Housing',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Health',
  'Income',
  'Transfer',
  'Split Settlement',
  'Others',
];

function categorize(description = '') {
  const text = String(description).toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) return rule.category;
  }
  return 'Others';
}

function listCategories() {
  return CATEGORIES;
}

module.exports = { categorize, listCategories, CATEGORIES };

// Starting categories. Groups have parentId null and carry the colours.
// These are deliberately generic: anything else comes from your own data
// (an import creates the categories it finds) or from Settings.

const group = (id, name, tint, deep, icon, kind = 'expense') =>
  ({ id, name, parentId: null, kind, tint, deep, icon })
const cat = (parentId, slug, name, extra = {}) =>
  ({ id: `${parentId}.${slug}`, name, parentId, kind: parentId === 'income' ? 'income' : 'expense', ...extra })

export const DEFAULT_CATEGORIES = [
  group('food', 'Food', '#DAD4FF', '#7A6CF0', 'food'),
  cat('food', 'coffee', 'Coffee', { icon: 'coffee' }),
  cat('food', 'lunch', 'Lunch'),
  cat('food', 'dinner', 'Dinner'),
  cat('food', 'breakfast', 'Breakfast'),
  cat('food', 'desserts', 'Dessert'),
  cat('food', 'snacks', 'Snacks'),

  group('transport', 'Transport', '#CFE6FF', '#3B82F6', 'car'),
  cat('transport', 'car', 'Gas'),
  cat('transport', 'parking', 'Parking'),
  cat('transport', 'taxi', 'Taxi'),

  group('outdoor', 'Going out', '#FFE27A', '#E0A800', 'film'),
  cat('outdoor', 'cinema', 'Cinema'),
  cat('outdoor', 'other', 'Outings'),

  group('subscriptions', 'Subscriptions', '#FFD1E3', '#E0527A', 'repeat'),

  group('extra', 'Extra', '#C8F1DB', '#2FA36B', 'gift'),
  cat('extra', 'other', 'Other'),
  cat('extra', 'health', 'Health'),

  group('sports', 'Sports', '#C5F0F2', '#0E9AA7', 'ball'),
  cat('sports', 'gym', 'Gym'),

  group('hygiene', 'Hygiene', '#E4E7EC', '#7A828F', 'drop'),
  cat('hygiene', 'haircut', 'Haircut'),
  cat('hygiene', 'other', 'Other'),

  group('income', 'Income', '#C8F1DB', '#2FA36B', 'dollar', 'income'),
  cat('income', 'salary', 'Salary'),
  cat('income', 'other', 'Other income'),
  // balance fixes: they move the number but aren't money earned
  cat('income', 'correction', 'Correction', { countsAsIncome: false }),
].map((c, i) => ({ order: i, archived: false, ...c }))

export const DEFAULT_SETTINGS = {
  monthlyIncome: 0,
  withOptions: ['alone', 'partner', 'work', 'family', 'friends'],
  withLabels: { alone: 'Alone', partner: 'Partner', work: 'Work', family: 'Family', friends: 'Friends' },
  // words in an imported note that mean "with my partner", set from Settings
  partnerWords: [],
  lastExport: null,
  // monthly items: { id, type, amount, categoryId, place, note, account, with, day, start, lastMade, stopped }
  recurring: [],
  // 4: who-with tags redone with the alone / work / family / friends / otherwise together rule
  withRule: 0,
}

// colours for the "with" tags, by position in the list above
export const WITH_PALETTE = ['#7A6CF0', '#E0527A', '#3B82F6', '#2FA36B', '#E0A800', '#0E9AA7']
export const withColour = (key, settings) => {
  const i = settings.withOptions.indexOf(key)
  return i < 0 ? '#B9BEC8' : WITH_PALETTE[i % WITH_PALETTE.length]
}

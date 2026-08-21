export interface Category {
  id: string;
  label: string;
  emoji: string;
}

export const CATEGORIES: Category[] = [
  { id: "groceries", label: "Market", emoji: "🛒" },
  { id: "food", label: "Yemek", emoji: "🍽️" },
  { id: "rent", label: "Kira", emoji: "🏠" },
  { id: "utilities", label: "Faturalar", emoji: "💡" },
  { id: "transport", label: "Ulaşım", emoji: "🚗" },
  { id: "flight", label: "Uçak", emoji: "✈️" },
  { id: "hotel", label: "Konaklama", emoji: "🏨" },
  { id: "entertainment", label: "Eğlence", emoji: "🎬" },
  { id: "shopping", label: "Alışveriş", emoji: "🛍️" },
  { id: "health", label: "Sağlık", emoji: "💊" },
  { id: "gift", label: "Hediye", emoji: "🎁" },
  { id: "wedding", label: "Düğün", emoji: "💍" },
  { id: "other", label: "Diğer", emoji: "📄" },
];

export function categoryOf(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export const GROUP_TYPES = [
  { id: "home", label: "Ev Arkadaşları", emoji: "🏠" },
  { id: "trip", label: "Seyahat", emoji: "✈️" },
  { id: "event", label: "Etkinlik", emoji: "🎉" },
  { id: "couple", label: "Çift", emoji: "💑" },
  { id: "other", label: "Diğer", emoji: "👥" },
] as const;

export const GROUP_EMOJIS = ["🏠", "✈️", "🏖️", "🎉", "💑", "💍", "🏔️", "🚗", "🎓", "🍕", "⚽", "🎮"];
export const GROUP_COLORS = ["#059669", "#0ea5e9", "#8b5cf6", "#f59e0b", "#f43f5e", "#14b8a6"];

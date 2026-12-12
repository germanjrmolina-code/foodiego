export type Food = {
  id: number;
  name: string;
  category: string;
  price: number;
  emoji: string;
  description: string;
};

export const foods: Food[] = [
  { id: 1, name: "Classic Cheeseburger", category: "Burgers", price: 149, emoji: "🍔", description: "Juicy beef, fresh lettuce and melted cheese." },
  { id: 2, name: "Crispy Chicken", category: "Chicken", price: 129, emoji: "🍗", description: "Golden crispy chicken with our special sauce." },
  { id: 3, name: "Pepperoni Pizza", category: "Pizza", price: 299, emoji: "🍕", description: "Cheesy pizza topped with pepperoni." },
  { id: 4, name: "French Fries", category: "Sides", price: 79, emoji: "🍟", description: "Crispy golden fries, perfect for sharing." },
  { id: 5, name: "Chicken Sandwich", category: "Chicken", price: 119, emoji: "🥪", description: "Freshly made sandwich with crispy chicken." },
  { id: 6, name: "Chocolate Shake", category: "Drinks", price: 99, emoji: "🥤", description: "Rich and creamy chocolate goodness." },
];

export const categories = ["All", "Burgers", "Chicken", "Pizza", "Sides", "Drinks"];

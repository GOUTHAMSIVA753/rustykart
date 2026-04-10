export type UserRole = 'buyer' | 'seller' | 'delivery';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  createdAt: string;
}

export interface Product {
  id: string;
  sellerId: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  description: string;
  images: string[];
  isSecondHand: boolean;
  condition?: string;
  status: 'available' | 'sold_out' | 'removed';
  restockDeadline?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  buyerId: string;
  sellerId: string;
  deliveryPartnerId?: string;
  productId: string;
  status: 'pending' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';
  totalPrice: number;
  pickupLocation: string;
  dropLocation: string;
  rejectedBy?: string[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  timestamp: string;
}

export interface ChatThread {
  id: string;
  participants: string[];
  productId: string;
  lastMessage?: string;
  updatedAt: string;
  offerPrice?: number;
  offerStatus?: 'pending' | 'accepted' | 'rejected';
  offeredBy?: string;
}

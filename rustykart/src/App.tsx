/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc, 
  updateDoc,
  serverTimestamp,
  Timestamp,
  getDocs,
  deleteDoc
} from 'firebase/firestore';
import { 
  ShoppingBag, 
  Store, 
  Truck, 
  LogOut, 
  Plus, 
  MessageCircle, 
  Search, 
  Filter, 
  ChevronRight, 
  MapPin, 
  Phone, 
  Clock,
  CheckCircle2,
  Package,
  ArrowLeft,
  Send,
  X,
  Eye,
  EyeOff,
  MessageSquare
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from './firebase';
import { cn } from './lib/utils';
import { UserProfile, Product, Order, UserRole, ChatMessage, ChatThread } from './types';

// --- Constants ---
const CATEGORIES = [
  "Electronics & Gadgets", "Fashion & Apparel", "Home & Kitchen", 
  "Beauty & Personal Care", "Sports & Outdoors", "Books & Stationery", 
  "Toys & Baby Products", "Groceries & Gourmet", "Automotive Accessories", 
  "Pet Supplies", "Health & Wellness"
];

const USERID_SUFFIX = "@rustykart.local";

// --- Components ---

const Button = ({ 
  children, 
  className, 
  variant = 'primary', 
  size = 'md',
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger', size?: 'sm' | 'md' | 'lg' }) => {
  const variants = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/20',
    secondary: 'bg-white/10 backdrop-blur-md text-white border border-white/20 hover:bg-white/20',
    outline: 'bg-transparent border border-gray-200 text-gray-700 hover:bg-gray-50',
    ghost: 'bg-transparent text-gray-600 hover:bg-gray-100',
    danger: 'bg-red-500 text-white hover:bg-red-600'
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2 rounded-xl text-sm',
    lg: 'px-6 py-3 rounded-2xl text-base'
  };

  return (
    <button 
      className={cn(
        'font-medium transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

const Card = ({ children, className, onClick }: { children: React.ReactNode, className?: string, onClick?: () => void }) => (
  <div 
    onClick={onClick}
    className={cn(
      'bg-white/80 backdrop-blur-xl border border-white/20 rounded-3xl shadow-xl overflow-hidden', 
      onClick && "cursor-pointer",
      className
    )}
  >
    {children}
  </div>
);

const Input = ({ label, icon, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string, icon?: React.ReactNode }) => (
  <div className="space-y-1.5">
    {label && <label className="text-sm font-medium text-gray-700 ml-1">{label}</label>}
    <div className="relative">
      <input 
        className={cn(
          "w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all",
          icon && "pr-12"
        )}
        {...props}
      />
      {icon && (
        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">
          {icon}
        </div>
      )}
    </div>
  </div>
);

const Select = ({ label, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string, options: string[] }) => (
  <div className="space-y-1.5">
    {label && <label className="text-sm font-medium text-gray-700 ml-1">{label}</label>}
    <select 
      className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
      {...props}
    >
      <option value="">Select category</option>
      {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
    </select>
  </div>
);

// --- Main App ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'home' | 'buyer' | 'seller' | 'delivery' | 'chat'>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeChat, setActiveChat] = useState<ChatThread | null>(null);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const orderStatusRef = useRef<Record<string, string>>({});

  const [notification, setNotification] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  const [confirmModal, setConfirmModal] = useState<{ message: string, onConfirm: () => void } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleConfirm = () => {
    if (confirmModal) {
      confirmModal.onConfirm();
      setConfirmModal(null);
    }
  };

  // Auth Listener
  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const docRef = doc(db, 'users', u.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!profile) return;
    const q = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatThread));
      docs.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      setChats(docs);
    });
    return unsubscribe;
  }, [profile?.uid]);

  // Order Status Notification Listener
  useEffect(() => {
    if (!profile || profile.role !== 'buyer') return;
    
    const oq = query(collection(db, 'orders'), where('buyerId', '==', profile.uid));
    const unsubscribe = onSnapshot(oq, (snapshot) => {
      snapshot.docs.forEach(doc => {
        const order = { id: doc.id, ...doc.data() } as Order;
        const prevStatus = orderStatusRef.current[order.id];
        
        if (prevStatus && prevStatus !== order.status) {
          if (order.status === 'delivered') {
            showNotification(`🎉 Order #ORD-${order.id.slice(0,6)} has been delivered!`, 'success');
          } else if (order.status === 'picked_up') {
            showNotification(`🚚 Order #ORD-${order.id.slice(0,6)} has been picked up!`, 'success');
          } else if (order.status === 'accepted') {
            showNotification(`✅ Order #ORD-${order.id.slice(0,6)} has been accepted!`, 'success');
          }
        }
        orderStatusRef.current[order.id] = order.status;
      });
    }, (error) => {
      console.error("Order Notification Error:", error);
    });
    return unsubscribe;
  }, [profile?.uid]);

  const handleLogin = async (userId?: string, password?: string) => {
    try {
      if (userId && password) {
        const cleanId = userId.trim().toLowerCase();
        const email = cleanId.includes('@') ? cleanId : `${cleanId}${USERID_SUFFIX}`;
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const provider = new GoogleAuthProvider();
        await signInWithPopup(auth, provider);
      }
    } catch (error: any) {
      console.error("Login Error:", error);
      let message = "An error occurred during login.";
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        message = "Invalid User ID or password. If you don't have an account, please Sign Up first.";
      } else if (error.code === 'auth/too-many-requests') {
        message = "Too many failed login attempts. Please try again later.";
      } else if (error.code === 'auth/network-request-failed') {
        message = "Network error. Please check your internet connection.";
      }
      showNotification(message, 'error');
    }
  };

  const handleSignup = async (userId: string, password: string, extraData: { name: string, phone: string, address: string, email: string }) => {
    try {
      const cleanId = userId.trim().toLowerCase();
      const authEmail = cleanId.includes('@') ? cleanId : `${cleanId}${USERID_SUFFIX}`;
      const userCredential = await createUserWithEmailAndPassword(auth, authEmail, password);
      const u = userCredential.user;

      const profileData: UserProfile = {
        uid: u.uid,
        name: extraData.name,
        email: extraData.email,
        phone: extraData.phone,
        address: extraData.address,
        role: 'buyer', // Default role
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'users', u.uid), profileData);
      setProfile(profileData);
    } catch (error: any) {
      console.error("Signup Error:", error);
      let message = "An error occurred during signup.";
      if (error.code === 'auth/email-already-in-use') {
        message = "This User ID is already taken. Please choose a different one.";
      } else if (error.code === 'auth/invalid-email') {
        message = "Invalid User ID format. Please use only letters and numbers.";
      } else if (error.code === 'auth/weak-password') {
        message = "Password is too weak. Please use at least 6 characters.";
      }
      showNotification(message, 'error');
    }
  };

  const handleLogout = () => signOut(auth);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} onSignup={handleSignup} showNotification={showNotification} />;
  }

  if (!profile) {
    return <OnboardingView user={user} onComplete={setProfile} />;
  }

  async function handleBuy(product: Product, qty: number = 1, customPrice?: number) {
    if (!profile) return;
    const currentQuantity = product.quantity || 0;
    if (currentQuantity < qty) {
      showNotification(`Only ${currentQuantity} units available.`, 'error');
      return;
    }
    
    try {
      // Fetch seller profile for pickup location
      const sellerSnap = await getDoc(doc(db, 'users', product.sellerId));
      const sellerData = sellerSnap.exists() ? sellerSnap.data() as UserProfile : null;
      const pickupLocation = sellerData?.address || "Seller's Neighborhood";

      const orderData: Omit<Order, 'id'> = {
        buyerId: profile.uid,
        sellerId: product.sellerId,
        productId: product.id,
        status: 'pending',
        totalPrice: (customPrice || product.price) * qty,
        pickupLocation: pickupLocation,
        dropLocation: profile.address,
        createdAt: new Date().toISOString()
      };

      try {
        await addDoc(collection(db, 'orders'), orderData);
      } catch (e) {
        handleFirestoreError(e, OperationType.CREATE, 'orders');
      }
      
      const newQuantity = currentQuantity - qty;
      const updates: any = { quantity: newQuantity };
      
      if (newQuantity <= 0) {
        updates.status = 'sold_out';
        // Set 1 hour restock deadline
        const deadline = new Date();
        deadline.setHours(deadline.getHours() + 1);
        updates.restockDeadline = deadline.toISOString();
      }

      try {
        await updateDoc(doc(db, 'products', product.id), updates);
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `products/${product.id}`);
      }
      
      setSelectedProduct(null);
      showNotification("Order placed successfully! A delivery partner will be notified.");
    } catch (error: any) {
      console.error("Order Error:", error);
      let message = "Failed to place order. Please try again.";
      try {
        const parsed = JSON.parse(error.message);
        if (parsed.error.includes('permissions')) {
          message = "Permission denied. Please check your account settings.";
        }
      } catch (e) {}
      showNotification(message, 'error');
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-gray-900 font-sans selection:bg-blue-100">
      {/* Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 20 }}
            exit={{ opacity: 0, y: -50 }}
            className={cn(
              "fixed top-0 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-2xl shadow-2xl font-bold flex items-center gap-3",
              notification.type === 'success' ? "bg-green-600 text-white" : "bg-red-600 text-white"
            )}
          >
            {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <X className="w-5 h-5" />}
            {notification.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Modal */}
      <AnimatePresence>
        {confirmModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="max-w-sm w-full"
            >
              <Card className="p-6 space-y-6">
                <div className="space-y-2 text-center">
                  <h3 className="text-xl font-bold">Are you sure?</h3>
                  <p className="text-gray-500">{confirmModal.message}</p>
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => setConfirmModal(null)}>Cancel</Button>
                  <Button variant="danger" className="flex-1" onClick={handleConfirm}>Confirm</Button>
                </div>
              </Card>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/70 backdrop-blur-md border-b border-gray-200/50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('home')}>
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
              <ShoppingBag className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight">rusty<span className="text-blue-600">kart</span></span>
          </div>

          <div className="flex items-center gap-6">
            <nav className="hidden md:flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
              <button 
                onClick={() => setView('buyer')}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-sm font-bold transition-all",
                  view === 'buyer' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Buy
              </button>
              <button 
                onClick={() => setView('seller')}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-sm font-bold transition-all",
                  view === 'seller' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Sell
              </button>
              <button 
                onClick={() => setView('delivery')}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-sm font-bold transition-all",
                  view === 'delivery' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
                )}
              >
                Deliver
              </button>
            </nav>

            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={handleLogout} className="p-2 text-gray-400 hover:text-red-600">
                <LogOut className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pt-8 pb-24 md:pb-8">
        <AnimatePresence mode="wait">
          {view === 'home' && <HomeView profile={profile} setView={setView} />}
          {view === 'buyer' && <BuyerView profile={profile} onSelectProduct={setSelectedProduct} onOpenChat={setActiveChat} setView={setView} showNotification={showNotification} setConfirmModal={setConfirmModal} chats={chats} />}
          {view === 'seller' && <SellerView profile={profile} showNotification={showNotification} setConfirmModal={setConfirmModal} onOpenChat={(c) => { setActiveChat(c); setView('chat'); }} chats={chats} />}
          {view === 'delivery' && <DeliveryView profile={profile} showNotification={showNotification} />}
          {view === 'chat' && <ChatView profile={profile} thread={activeChat} onBack={() => setView(profile.role === 'seller' ? 'seller' : 'buyer')} onBuy={(p, price) => handleBuy(p, 1, price)} />}
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-6 py-3 flex justify-between items-center z-50">
        <button 
          onClick={() => setView('buyer')}
          className={cn(
            "flex flex-col items-center gap-1 transition-all",
            view === 'buyer' ? "text-blue-600" : "text-gray-400"
          )}
        >
          <ShoppingBag className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Buy</span>
        </button>
        <button 
          onClick={() => setView('seller')}
          className={cn(
            "flex flex-col items-center gap-1 transition-all",
            view === 'seller' ? "text-blue-600" : "text-gray-400"
          )}
        >
          <Store className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Sell</span>
        </button>
        <button 
          onClick={() => setView('delivery')}
          className={cn(
            "flex flex-col items-center gap-1 transition-all",
            view === 'delivery' ? "text-blue-600" : "text-gray-400"
          )}
        >
          <Truck className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Deliver</span>
        </button>
        <button 
          onClick={() => setView('chat')}
          className={cn(
            "flex flex-col items-center gap-1 transition-all",
            view === 'chat' ? "text-blue-600" : "text-gray-400"
          )}
        >
          <MessageSquare className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Chat</span>
        </button>
      </nav>

      {/* Product Detail Modal */}
      <AnimatePresence>
        {selectedProduct && profile && (
          <ProductDetailModal 
            product={selectedProduct} 
            onClose={() => setSelectedProduct(null)} 
            onBuy={(qty, price) => handleBuy(selectedProduct, qty, price)} 
            onChat={(p) => handleStartChat(p)}
            bargainPrice={profile.role === 'buyer' ? (chats.find(c => c.productId === selectedProduct.id && c.offerStatus === 'accepted')?.offerPrice) : undefined}
          />
        )}
      </AnimatePresence>
    </div>
  );

  async function handleStartChat(product: Product) {
    if (!profile) return;
    
    const chatId = [profile.uid, product.sellerId].sort().join('_') + '_' + product.id;
    const chatRef = doc(db, 'chats', chatId);
    const chatSnap = await getDoc(chatRef);

    if (!chatSnap.exists()) {
      await setDoc(chatRef, {
        id: chatId,
        participants: [profile.uid, product.sellerId],
        productId: product.id,
        updatedAt: new Date().toISOString()
      });
    }

    setActiveChat({
      id: chatId,
      participants: [profile.uid, product.sellerId],
      productId: product.id,
      updatedAt: new Date().toISOString()
    });
    setSelectedProduct(null);
    setView('chat');
  }
}

// --- Sub-Views ---

function LoginView({ onLogin, onSignup, showNotification }: { onLogin: (u?: string, p?: string) => void, onSignup: (u: string, p: string, data: any) => void, showNotification: (m: string, t?: 'success' | 'error') => void }) {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignup, setIsSignup] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignup) {
      if (userId.trim().length < 3) {
        showNotification("User ID must be at least 3 characters.", 'error');
        return;
      }
      if (password.length < 6) {
        showNotification("Password must be at least 6 characters long.", 'error');
        return;
      }
      if (password !== confirmPassword) {
        showNotification("Passwords do not match.", 'error');
        return;
      }
      onSignup(userId, password, { name, email, phone, address });
    } else {
      onLogin(userId, password);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f9fa] p-4 py-12">
      <Card className="max-w-md w-full p-8 text-center space-y-6">
        <div className="space-y-2">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-blue-500/40 mx-auto mb-6">
            <ShoppingBag className="text-white w-10 h-10" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Welcome to rustykart</h1>
          <p className="text-gray-500">The fastest way to buy and sell products in your neighborhood.</p>
        </div>

        {/* Toggle Button */}
        <div className="flex p-1 bg-gray-100 rounded-xl">
          <button 
            onClick={() => setIsSignup(false)}
            className={cn(
              "flex-1 py-2 text-sm font-bold rounded-lg transition-all",
              !isSignup ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            Existing User
          </button>
          <button 
            onClick={() => setIsSignup(true)}
            className={cn(
              "flex-1 py-2 text-sm font-bold rounded-lg transition-all",
              isSignup ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            New User
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <div className="space-y-1">
            <Input 
              label="User ID" 
              type="text" 
              value={userId} 
              onChange={e => setUserId(e.target.value.toLowerCase().replace(/\s/g, ''))} 
              placeholder="e.g. goutham123"
              required 
            />
            <p className="text-[10px] text-gray-400 ml-1">
              {isSignup ? "Choose a unique ID for your account." : "Enter the ID you used during signup."}
            </p>
          </div>

          {isSignup && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-4"
            >
              <Input label="Full Name" value={name} onChange={e => setName(e.target.value)} required />
              <Input label="Email Address" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
              <Input label="Mobile Number" type="tel" value={phone} onChange={e => setPhone(e.target.value)} required />
              <Input label="Delivery Address" value={address} onChange={e => setAddress(e.target.value)} required />
            </motion.div>
          )}

          <Input 
            label="Password" 
            type={showPassword ? "text" : "password"} 
            value={password} 
            onChange={e => setPassword(e.target.value)} 
            required 
            icon={
              <button 
                type="button" 
                onClick={() => setShowPassword(!showPassword)}
                className="hover:text-gray-600 transition-colors"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            }
          />

          {isSignup && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
            >
              <Input 
                label="Confirm Password" 
                type={showPassword ? "text" : "password"} 
                value={confirmPassword} 
                onChange={e => setConfirmPassword(e.target.value)} 
                required 
              />
            </motion.div>
          )}

          <Button type="submit" className="w-full py-3">
            {isSignup ? 'Create Account' : 'Sign In'}
          </Button>
        </form>

        <div className="flex items-center justify-center gap-2 text-sm">
          <span className="text-gray-500">
            {isSignup ? 'Already have an account?' : "Don't have an account?"}
          </span>
          <button 
            onClick={() => setIsSignup(!isSignup)}
            className="text-blue-600 font-bold hover:underline"
          >
            {isSignup ? 'Sign In' : 'Sign Up'}
          </button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"></div></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-gray-500">Or continue with</span></div>
        </div>

        <Button onClick={() => onLogin()} variant="outline" className="w-full py-3">
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-6 h-6 mr-2" alt="Google" />
          Google
        </Button>

        <div className="pt-4 border-t border-gray-100">
          <div className="flex justify-center gap-8 text-sm text-gray-400 font-medium">
            <span className="flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-green-500" /> Fast Delivery</span>
            <span className="flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-green-500" /> Secure Payments</span>
          </div>
        </div>
      </Card>
    </div>
  );
}

function OnboardingView({ user, onComplete }: { user: FirebaseUser, onComplete: (p: UserProfile) => void }) {
  const [formData, setFormData] = useState({
    name: user.displayName || '',
    phone: '',
    address: '',
    role: 'buyer' as UserRole
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const profile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      ...formData,
      createdAt: new Date().toISOString()
    };
    await setDoc(doc(db, 'users', user.uid), profile);
    onComplete(profile);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f9fa] p-4">
      <Card className="max-w-lg w-full p-8">
        <h2 className="text-2xl font-bold mb-6">Complete Your Profile</h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          <Input label="Full Name" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} required />
          <Input label="Phone Number" type="tel" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} required />
          <Input label="Delivery Address" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} required />
          
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700 ml-1">Default Role</label>
            <div className="grid grid-cols-3 gap-3">
              {(['buyer', 'seller', 'delivery'] as UserRole[]).map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setFormData({...formData, role: r})}
                  className={cn(
                    "py-3 rounded-xl border-2 transition-all flex flex-col items-center gap-2",
                    formData.role === r ? "border-blue-600 bg-blue-50 text-blue-600" : "border-gray-100 hover:border-gray-200"
                  )}
                >
                  {r === 'buyer' && <ShoppingBag className="w-5 h-5" />}
                  {r === 'seller' && <Store className="w-5 h-5" />}
                  {r === 'delivery' && <Truck className="w-5 h-5" />}
                  <span className="text-xs font-bold uppercase tracking-wider">{r}</span>
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" className="w-full py-4">Save & Continue</Button>
        </form>
      </Card>
    </div>
  );
}

function HomeView({ profile, setView }: { profile: UserProfile, setView: (v: any) => void }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-12"
    >
      <div className="text-center space-y-4">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">Hello, {profile.name.split(' ')[0]}! 👋</h1>
        <p className="text-gray-500 text-lg max-w-2xl mx-auto">What would you like to do today? Switch between modes to buy, sell, or deliver.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <RoleCard 
          title="Buyer Mode" 
          description="Browse thousands of products and get them delivered today."
          icon={<ShoppingBag className="w-8 h-8" />}
          color="bg-blue-600"
          onClick={() => setView('buyer')}
        />
        <RoleCard 
          title="Seller Mode" 
          description="List your new or second-hand items and reach local buyers."
          icon={<Store className="w-8 h-8" />}
          color="bg-purple-600"
          onClick={() => setView('seller')}
        />
        <RoleCard 
          title="Delivery Partner" 
          description="Earn money by delivering orders in your neighborhood."
          icon={<Truck className="w-8 h-8" />}
          color="bg-orange-600"
          onClick={() => setView('delivery')}
        />
      </div>

      <div className="pt-12">
        <Card className="p-8 bg-gradient-to-br from-blue-600 to-blue-800 text-white border-none">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-4">
              <h2 className="text-3xl font-bold">Same-Day Delivery Guaranteed</h2>
              <p className="text-blue-100 text-lg">Order before 2 PM and get your items delivered by evening. Fast, secure, and reliable.</p>
              <Button variant="secondary" onClick={() => setView('buyer')}>Start Shopping Now</Button>
            </div>
            <div className="relative w-48 h-48">
              <motion.div 
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="absolute inset-0 flex items-center justify-center"
              >
                <Package className="w-32 h-32 text-blue-200/50" />
              </motion.div>
            </div>
          </div>
        </Card>
      </div>
    </motion.div>
  );
}

function RoleCard({ title, description, icon, color, onClick }: any) {
  return (
    <motion.div 
      whileHover={{ y: -8 }}
      onClick={onClick}
      className="cursor-pointer group"
    >
      <Card className="p-8 h-full flex flex-col items-center text-center space-y-4 hover:border-blue-200 transition-all">
        <div className={cn("w-16 h-16 rounded-2xl flex items-center justify-center text-white shadow-xl transition-transform group-hover:scale-110", color)}>
          {icon}
        </div>
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="text-gray-500">{description}</p>
        <div className="pt-4 mt-auto">
          <span className="text-blue-600 font-bold flex items-center gap-1 group-hover:gap-2 transition-all">
            Enter Mode <ChevronRight className="w-4 h-4" />
          </span>
        </div>
      </Card>
    </motion.div>
  );
}

function BuyerView({ profile, onSelectProduct, onOpenChat, setView, showNotification, setConfirmModal, chats }: any) {
  const [products, setProducts] = useState<Product[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'second-hand' | 'my-orders' | 'chats'>('all');
  const [acceptedOffers, setAcceptedOffers] = useState<Record<string, number>>({});

  useEffect(() => {
    const q = query(collection(db, 'products'), where('status', '==', 'available'));
    const unsubscribeProducts = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      docs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setProducts(docs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'products');
    });

    const oq = query(collection(db, 'orders'), where('buyerId', '==', profile.uid));
    const unsubscribeOrders = onSnapshot(oq, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      docs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setMyOrders(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    });

    // Extract accepted offers from chats prop
    const offers: Record<string, number> = {};
    chats.forEach((c: ChatThread) => {
      if (c.offerStatus === 'accepted') {
        offers[c.productId] = c.offerPrice!;
      }
    });
    setAcceptedOffers(offers);

    return () => {
      unsubscribeProducts();
      unsubscribeOrders();
    };
  }, [profile.uid, chats]);

  const handleCancelOrder = async (order: Order) => {
    setConfirmModal({
      message: "Are you sure you want to cancel this order?",
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, 'orders', order.id), { status: 'cancelled' });
          // Restock the product
          const productRef = doc(db, 'products', order.productId);
          const productSnap = await getDoc(productRef);
          if (productSnap.exists()) {
            const currentQty = productSnap.data().quantity || 0;
            await updateDoc(productRef, {
              quantity: currentQty + 1,
              status: 'available',
              restockDeadline: null
            });
          }
          showNotification("Order cancelled and product restocked.");
        } catch (error) {
          console.error("Cancel Order Error:", error);
          showNotification("Failed to cancel order.", 'error');
        }
      }
    });
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(search.toLowerCase()) &&
    (category === '' || p.category === category) &&
    (activeTab === 'all' ? !p.isSecondHand : p.isSecondHand)
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row gap-6 items-center justify-between">
        <div className="flex bg-gray-100 p-1 rounded-2xl w-full md:w-auto">
          <button 
            onClick={() => setActiveTab('all')}
            className={cn(
              "flex-1 md:w-32 py-2.5 rounded-xl font-bold transition-all",
              activeTab === 'all' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            New
          </button>
          <button 
            onClick={() => setActiveTab('second-hand')}
            className={cn(
              "flex-1 md:w-32 py-2.5 rounded-xl font-bold transition-all",
              activeTab === 'second-hand' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            Used
          </button>
          <button 
            onClick={() => setActiveTab('my-orders')}
            className={cn(
              "flex-1 md:w-32 py-2.5 rounded-xl font-bold transition-all",
              activeTab === 'my-orders' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            Orders
          </button>
          <button 
            onClick={() => setActiveTab('chats')}
            className={cn(
              "flex-1 md:w-32 py-2.5 rounded-xl font-bold transition-all",
              activeTab === 'chats' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
            )}
          >
            Chats
          </button>
        </div>

        {activeTab !== 'my-orders' && (
          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input 
              type="text"
              placeholder={`Search ${activeTab === 'all' ? 'new' : 'second hand'} products...`}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white border border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all shadow-sm"
            />
          </div>
        )}
      </div>

      {activeTab === 'my-orders' ? (
        <div className="grid md:grid-cols-2 gap-6">
          {myOrders.map(order => (
            <Card key={order.id} className="p-6 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-gray-400 uppercase">#ORD-{order.id.slice(0,6)}</span>
                <span className={cn(
                  "px-2 py-1 rounded-full text-[10px] font-bold uppercase",
                  order.status === 'delivered' ? "bg-green-100 text-green-600" : 
                  order.status === 'cancelled' ? "bg-red-100 text-red-600" : "bg-blue-100 text-blue-600"
                )}>
                  {order.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex gap-4">
                <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center">
                  <Package className="text-gray-400" />
                </div>
                <div className="flex-1">
                  <p className="font-bold">Order Total: ₹{order.totalPrice}</p>
                  <p className="text-xs text-gray-400 mb-2">{new Date(order.createdAt).toLocaleDateString()}</p>
                  
                  {order.deliveryPartnerId && (
                    <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg border border-blue-100">
                      <Truck className="w-4 h-4 text-blue-600" />
                      <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider">
                        Delivery Partner Assigned
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="p-3 bg-gray-50 rounded-xl space-y-1">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Pickup From</p>
                  <p className="text-xs font-medium">{order.pickupLocation}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl space-y-1">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Deliver To</p>
                  <p className="text-xs font-medium">{order.dropLocation}</p>
                </div>
              </div>
              {order.status === 'pending' && (
                <Button variant="danger" className="w-full py-2 text-xs" onClick={() => handleCancelOrder(order)}>
                  Cancel Order
                </Button>
              )}
            </Card>
          ))}
          {myOrders.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-4">
              <ShoppingBag className="w-16 h-16 text-gray-200 mx-auto" />
              <h3 className="text-xl font-bold text-gray-400">No orders yet</h3>
            </div>
          )}
        </div>
      ) : activeTab === 'chats' ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {chats.map(chat => (
            <Card key={chat.id} className="p-6 cursor-pointer hover:border-blue-200 transition-all" onClick={() => onOpenChat(chat)}>
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <MessageSquare className="text-blue-600 w-6 h-6" />
                </div>
                <div className="flex-1 overflow-hidden">
                  <h4 className="font-bold truncate">Negotiation</h4>
                  <p className="text-xs text-gray-500 truncate">{chat.lastMessage || 'No messages yet'}</p>
                </div>
                <ChevronRight className="text-gray-300 w-5 h-5" />
              </div>
              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center">
                <span className="text-[10px] text-gray-400">{new Date(chat.updatedAt).toLocaleDateString()}</span>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Open Chat</span>
              </div>
            </Card>
          ))}
          {chats.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-4">
              <MessageCircle className="w-16 h-16 text-gray-200 mx-auto" />
              <h3 className="text-xl font-bold text-gray-400">No active chats</h3>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 w-full overflow-x-auto pb-2">
            <Button 
              variant={category === '' ? 'primary' : 'outline'} 
              onClick={() => setCategory('')}
              className="whitespace-nowrap rounded-full px-6"
            >
              All Categories
            </Button>
            {CATEGORIES.map(cat => (
              <Button 
                key={cat}
                variant={category === cat ? 'primary' : 'outline'} 
                onClick={() => setCategory(cat)}
                className="whitespace-nowrap rounded-full px-6"
              >
                {cat}
              </Button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {[1,2,3,4].map(i => <div key={i} className="aspect-[3/4] bg-gray-200 animate-pulse rounded-3xl" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {filteredProducts.length === 0 ? (
                <div className="col-span-full py-20 text-center space-y-4">
                  <Package className="w-16 h-16 text-gray-200 mx-auto" />
                  <h3 className="text-xl font-bold text-gray-400">No products found</h3>
                </div>
              ) : (
                filteredProducts.map(product => (
                  <ProductCard 
                    key={product.id} 
                    product={product} 
                    onClick={() => onSelectProduct(product)} 
                    bargainPrice={acceptedOffers[product.id]}
                  />
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ProductCard({ product, onClick, bargainPrice }: { product: Product, onClick: () => void, bargainPrice?: number }) {
  return (
    <motion.div 
      whileHover={{ y: -4 }}
      onClick={onClick}
      className="cursor-pointer group"
    >
      <Card className="h-full border-none shadow-md hover:shadow-xl transition-all">
        <div className="aspect-square relative overflow-hidden bg-gray-100">
          <img 
            src={product.images[0] || `https://picsum.photos/seed/${product.id}/400/400`} 
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
          {product.isSecondHand && (
            <div className="absolute top-3 left-3 px-2 py-1 bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider rounded-md shadow-lg">
              Second Hand
            </div>
          )}
          <div className="absolute bottom-3 right-3 px-3 py-1 bg-white/90 backdrop-blur-md text-blue-600 font-bold rounded-full shadow-lg">
            {bargainPrice ? (
              <div className="flex flex-col items-end leading-tight">
                <span className="text-[10px] line-through text-gray-400">₹{product.price}</span>
                <span>₹{bargainPrice}</span>
              </div>
            ) : (
              `₹${product.price}`
            )}
          </div>
        </div>
        <div className="p-4 space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-blue-600 uppercase tracking-wider">{product.category}</p>
            <span className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded-full",
              product.quantity <= 5 ? "bg-red-100 text-red-600" : "bg-green-100 text-green-600"
            )}>
              {product.quantity} in stock
            </span>
          </div>
          <h3 className="font-bold text-gray-900 truncate">{product.name}</h3>
          <div className="flex items-center gap-1 text-gray-400 text-xs">
            <Clock className="w-3 h-3" />
            <span>Same-day delivery</span>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function SellerView({ profile, showNotification, setConfirmModal, onOpenChat, chats }: { profile: UserProfile, showNotification: (m: string, t?: 'success' | 'error') => void, setConfirmModal: (v: any) => void, onOpenChat: (c: ChatThread) => void, chats: ChatThread[] }) {
  const [showForm, setShowForm] = useState(false);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [soldOrders, setSoldOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'listings' | 'sales' | 'chats'>('listings');
  const [restockProduct, setRestockProduct] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'products'), where('sellerId', '==', profile.uid));
    const unsubscribeProducts = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      docs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setMyProducts(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'products');
    });

    const oq = query(collection(db, 'orders'), where('sellerId', '==', profile.uid));
    const unsubscribeOrders = onSnapshot(oq, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      docs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setSoldOrders(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    });

    return () => {
      unsubscribeProducts();
      unsubscribeOrders();
    };
  }, [profile.uid]);

  const handleDeleteProduct = async (productId: string) => {
    setConfirmModal({
      message: "Are you sure you want to delete this product?",
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'products', productId));
          showNotification("Product deleted successfully.");
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
          showNotification("Failed to delete product.", 'error');
        }
      }
    });
  };

  const handleRestock = async (qty: number) => {
    if (!restockProduct) return;
    const product = myProducts.find(p => p.id === restockProduct);
    const currentQty = product?.quantity || 0;
    try {
      await updateDoc(doc(db, 'products', restockProduct), {
        quantity: currentQty + qty,
        status: 'available',
        restockDeadline: null
      });
      showNotification("Product restocked successfully.");
      setRestockProduct(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${restockProduct}`);
      showNotification("Failed to restock.", 'error');
    }
  };

  // Check for expired restock deadlines
  useEffect(() => {
    const interval = setInterval(async () => {
      const now = new Date();
      for (const product of myProducts) {
        if (product.status === 'sold_out' && product.restockDeadline) {
          const deadline = new Date(product.restockDeadline);
          if (now > deadline) {
            await updateDoc(doc(db, 'products', product.id), {
              status: 'removed'
            });
            showNotification(`Product "${product.name}" has been automatically removed as the 1-hour restock time passed.`, 'error');
          }
        }
      }
    }, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [myProducts]);

  return (
    <div className="space-y-12">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Seller Dashboard</h2>
          <p className="text-gray-500">Manage your listings and track your sales.</p>
        </div>
        <div className="flex gap-3">
          <div className="flex bg-gray-100 p-1 rounded-xl">
            <button 
              onClick={() => setActiveTab('listings')}
              className={cn(
                "px-4 py-2 text-sm font-bold rounded-lg transition-all",
                activeTab === 'listings' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Listings
            </button>
            <button 
              onClick={() => setActiveTab('sales')}
              className={cn(
                "px-4 py-2 text-sm font-bold rounded-lg transition-all",
                activeTab === 'sales' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Sales
            </button>
            <button 
              onClick={() => setActiveTab('chats')}
              className={cn(
                "px-4 py-2 text-sm font-bold rounded-lg transition-all",
                activeTab === 'chats' ? "bg-white shadow-sm text-blue-600" : "text-gray-500 hover:text-gray-700"
              )}
            >
              Chats
            </button>
          </div>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="w-5 h-5" />
            List New
          </Button>
        </div>
      </div>

      {activeTab === 'listings' ? (
        <div className="space-y-6">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Package className="w-5 h-5 text-blue-600" />
            Your Listings
          </h3>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {myProducts.map(product => (
              <Card key={product.id} className={cn("p-4 flex flex-col gap-4", product.status === 'removed' && "opacity-60")}>
                <div className="flex gap-4">
                  <img src={product.images[0]} className="w-24 h-24 rounded-2xl object-cover" referrerPolicy="no-referrer" />
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between items-start">
                      <h3 className="font-bold truncate">{product.name}</h3>
                      {product.status === 'removed' && <span className="text-[8px] bg-gray-200 px-1 rounded font-bold">REMOVED</span>}
                    </div>
                    <p className="text-blue-600 font-bold">₹{product.price}</p>
                    <div className="flex flex-wrap gap-2">
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                        product.status === 'available' ? "bg-green-100 text-green-600" : 
                        product.status === 'sold_out' ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                      )}>
                        {product.status.replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-600 text-[10px] font-bold uppercase">
                        Qty: {product.quantity}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pt-2 border-t border-gray-100">
                  <Button variant="outline" className="flex-1 text-xs py-2" onClick={() => setRestockProduct(product.id)}>
                    Restock
                  </Button>
                  <Button variant="danger" className="flex-1 text-xs py-2" onClick={() => handleDeleteProduct(product.id)}>
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : activeTab === 'sales' ? (
        <div className="space-y-6">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-green-600" />
            Sold Products
          </h3>
          <Card className="overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-gray-500 text-xs font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Order ID</th>
                  <th className="px-6 py-4">Price</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {soldOrders.map(order => (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 font-medium">#ORD-{order.id.slice(0,6)}</td>
                    <td className="px-6 py-4 font-bold text-green-600">₹{order.totalPrice}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className={cn(
                          "px-2 py-1 rounded-full text-[10px] font-bold uppercase w-fit",
                          order.status === 'delivered' ? "bg-green-100 text-green-600" : "bg-blue-100 text-blue-600"
                        )}>
                          {order.status.replace('_', ' ')}
                        </span>
                        {order.deliveryPartnerId && (
                          <span className="text-[10px] text-gray-400 flex items-center gap-1">
                            <Truck className="w-3 h-3" /> Delivery Partner Assigned
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-400">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
                {soldOrders.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-gray-400">
                      No sales yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-purple-600" />
            Active Negotiations
          </h3>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {chats.map(chat => (
              <Card key={chat.id} className="p-6 cursor-pointer hover:border-blue-200 transition-all" onClick={() => onOpenChat(chat)}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center">
                    <MessageSquare className="text-purple-600 w-6 h-6" />
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <h4 className="font-bold truncate">Buyer Negotiation</h4>
                    <p className="text-xs text-gray-500 truncate">{chat.lastMessage || 'No messages yet'}</p>
                  </div>
                  <ChevronRight className="text-gray-300 w-5 h-5" />
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center">
                  <span className="text-[10px] text-gray-400">{new Date(chat.updatedAt).toLocaleDateString()}</span>
                  <span className="text-[10px] font-bold text-purple-600 uppercase tracking-widest">Open Chat</span>
                </div>
              </Card>
            ))}
            {chats.length === 0 && (
              <div className="col-span-full py-20 text-center space-y-4">
                <MessageCircle className="w-16 h-16 text-gray-200 mx-auto" />
                <h3 className="text-xl font-bold text-gray-400">No active negotiations</h3>
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {showForm && <ProductFormModal profile={profile} onClose={() => setShowForm(false)} showNotification={showNotification} />}
        {restockProduct && <RestockModal productId={restockProduct} onClose={() => setRestockProduct(null)} onRestock={handleRestock} />}
      </AnimatePresence>
    </div>
  );
}

function RestockModal({ productId, onClose, onRestock }: { productId: string, onClose: () => void, onRestock: (qty: number) => void }) {
  const [quantity, setQuantity] = useState('1');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(quantity);
    if (num > 0) {
      onRestock(num);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        className="max-w-md w-full"
      >
        <Card className="p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">Restock Product</h2>
            <Button variant="ghost" onClick={onClose} className="p-2"><X /></Button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            <Input 
              label="Quantity to add" 
              type="number" 
              min="1"
              value={quantity} 
              onChange={e => setQuantity(e.target.value)} 
              required 
              autoFocus
            />
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
              <Button type="submit" className="flex-1">Restock</Button>
            </div>
          </form>
        </Card>
      </motion.div>
    </div>
  );
}

function ProductFormModal({ profile, onClose, showNotification }: { profile: UserProfile, onClose: () => void, showNotification: (m: string, t?: 'success' | 'error') => void }) {
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    price: '',
    quantity: '1',
    description: '',
    isSecondHand: false,
    condition: 'Good',
    imageUrl: ''
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.imageUrl) {
      showNotification("Please provide a product image URL.", 'error');
      return;
    }
    setLoading(true);
    try {
      await addDoc(collection(db, 'products'), {
        ...formData,
        price: Number(formData.price),
        quantity: Number(formData.quantity),
        sellerId: profile.uid,
        status: 'available',
        images: [formData.imageUrl],
        createdAt: new Date().toISOString()
      });
      showNotification("Product listed successfully!");
      onClose();
    } catch (error) {
      console.error(error);
      showNotification("Failed to list product.", 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        className="max-w-2xl w-full"
      >
        <Card className="p-8 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold">List a Product</h2>
            <Button variant="ghost" onClick={onClose} className="p-2"><X /></Button>
          </div>

          <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <Input label="Product Name" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} required />
            </div>
            <Select label="Category" options={CATEGORIES} value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} required />
            <Input label="Price (₹)" type="number" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} required />
            <Input label="Quantity" type="number" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} required />
            <Input label="Image URL (Mandatory)" value={formData.imageUrl} onChange={e => setFormData({...formData, imageUrl: e.target.value})} placeholder="https://example.com/image.jpg" required />
            
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-sm font-medium text-gray-700 ml-1">Description</label>
              <textarea 
                className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all h-32"
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                required
              />
            </div>

            <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl md:col-span-2">
              <input 
                type="checkbox" 
                id="secondHand"
                checked={formData.isSecondHand}
                onChange={e => setFormData({...formData, isSecondHand: e.target.checked})}
                className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="secondHand" className="font-medium text-gray-700">This is a second-hand product</label>
            </div>

            {formData.isSecondHand && (
              <div className="md:col-span-2">
                <Select label="Condition" options={['Like New', 'Excellent', 'Good', 'Fair']} value={formData.condition} onChange={e => setFormData({...formData, condition: e.target.value})} />
              </div>
            )}

            <div className="md:col-span-2 pt-4">
              <Button type="submit" className="w-full py-4" disabled={loading}>
                {loading ? "Listing..." : "List Product"}
              </Button>
            </div>
          </form>
        </Card>
      </motion.div>
    </div>
  );
}

function ProductDetailModal({ product, onClose, onBuy, onChat, bargainPrice }: { product: Product, onClose: () => void, onBuy: (qty: number, price?: number) => void, onChat: (p: Product) => void, bargainPrice?: number }) {
  const [quantity, setQuantity] = useState(1);
  const currentPrice = bargainPrice || product.price;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, y: 100 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 100 }}
        className="max-w-4xl w-full"
      >
        <Card className="overflow-hidden">
          <div className="grid md:grid-cols-2">
            <div className="aspect-square bg-gray-100">
              <img src={product.images[0]} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <div className="p-8 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <span className="px-3 py-1 bg-blue-100 text-blue-600 text-xs font-bold rounded-full uppercase tracking-widest">{product.category}</span>
                <Button variant="ghost" onClick={onClose} className="p-2"><X /></Button>
              </div>
              <h2 className="text-3xl font-bold mb-2">{product.name}</h2>
              <div className="flex items-baseline gap-4 mb-6">
                {bargainPrice ? (
                  <div className="flex items-baseline gap-2">
                    <p className="text-3xl font-bold text-green-600">₹{bargainPrice}</p>
                    <p className="text-xl line-through text-gray-400">₹{product.price}</p>
                  </div>
                ) : (
                  <p className="text-3xl font-bold text-blue-600">₹{product.price}</p>
                )}
                <div className={cn(
                  "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                  product.quantity <= 5 ? "bg-red-100 text-red-600 animate-pulse" : "bg-green-100 text-green-600"
                )}>
                  {product.quantity} Units Available
                </div>
              </div>
              
              <div className="flex-1 space-y-6">
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Description</h4>
                  <p className="text-gray-600 leading-relaxed">{product.description}</p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Select Quantity</h4>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="w-10 h-10 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-all"
                    >
                      -
                    </button>
                    <span className="text-xl font-bold w-8 text-center">{quantity}</span>
                    <button 
                      onClick={() => setQuantity(Math.min(product.quantity, quantity + 1))}
                      className="w-10 h-10 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-all"
                    >
                      +
                    </button>
                  </div>
                </div>

                {product.isSecondHand && (
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-amber-600 uppercase">Condition</p>
                      <p className="font-bold text-amber-900">{product.condition}</p>
                    </div>
                    <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
                      <CheckCircle2 className="text-amber-600 w-6 h-6" />
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <Truck className="w-5 h-5 text-blue-500" />
                    <span>Estimated delivery: <span className="font-bold text-gray-900">Today</span></span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <MapPin className="w-5 h-5 text-blue-500" />
                    <span>Ships from your neighborhood</span>
                  </div>
                </div>
              </div>

              <div className="pt-8 grid grid-cols-2 gap-4">
                {product.isSecondHand && (
                  <Button variant="outline" className="py-4" onClick={() => onChat(product)}>
                    <MessageCircle className="w-5 h-5" />
                    Bargain
                  </Button>
                )}
                <Button className={cn("py-4", !product.isSecondHand && "col-span-2")} onClick={() => onBuy(quantity, bargainPrice)}>
                  Buy Now
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}

function ChatView({ profile, thread: initialThread, onBack, onBuy }: { profile: UserProfile, thread: ChatThread | null, onBack: () => void, onBuy: (p: Product, price: number) => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(initialThread);
  const [offerInput, setOfferInput] = useState('');
  const [showOfferInput, setShowOfferInput] = useState(false);

  useEffect(() => {
    if (!initialThread) return;
    
    // Listen to thread changes for real-time bargaining updates
    const unsubscribeThread = onSnapshot(doc(db, 'chats', initialThread.id), (doc) => {
      if (doc.exists()) {
        setThread({ id: doc.id, ...doc.data() } as ChatThread);
      }
    });

    const q = query(collection(db, 'chats', initialThread.id, 'messages'), orderBy('timestamp', 'asc'));
    const unsubscribeMessages = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `chats/${initialThread.id}/messages`);
    });

    // Fetch product details
    getDoc(doc(db, 'products', initialThread.productId)).then(snap => {
      if (snap.exists()) setProduct(snap.data() as Product);
    });

    return () => {
      unsubscribeThread();
      unsubscribeMessages();
    };
  }, [initialThread]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !thread) return;

    const messageData = {
      senderId: profile.uid,
      text: inputText,
      timestamp: new Date().toISOString()
    };

    await addDoc(collection(db, 'chats', thread.id, 'messages'), messageData);
    await updateDoc(doc(db, 'chats', thread.id), {
      lastMessage: inputText,
      updatedAt: new Date().toISOString()
    });
    setInputText('');
  };

  const handleMakeOffer = async () => {
    if (!thread || !offerInput || isNaN(Number(offerInput))) return;
    const price = Number(offerInput);
    
    await updateDoc(doc(db, 'chats', thread.id), {
      offerPrice: price,
      offerStatus: 'pending',
      offeredBy: profile.uid,
      updatedAt: new Date().toISOString(),
      lastMessage: `New offer: ₹${price}`
    });

    await addDoc(collection(db, 'chats', thread.id, 'messages'), {
      senderId: profile.uid,
      text: `📢 I'm offering ₹${price} for this product.`,
      timestamp: new Date().toISOString()
    });

    setShowOfferInput(false);
    setOfferInput('');
  };

  const handleAcceptOffer = async () => {
    if (!thread) return;
    await updateDoc(doc(db, 'chats', thread.id), {
      offerStatus: 'accepted',
      updatedAt: new Date().toISOString(),
      lastMessage: `Offer accepted: ₹${thread.offerPrice}`
    });

    await addDoc(collection(db, 'chats', thread.id, 'messages'), {
      senderId: profile.uid,
      text: `✅ I've accepted the offer of ₹${thread.offerPrice}.`,
      timestamp: new Date().toISOString()
    });
  };

  const handleRejectOffer = async () => {
    if (!thread) return;
    await updateDoc(doc(db, 'chats', thread.id), {
      offerStatus: 'rejected',
      updatedAt: new Date().toISOString(),
      lastMessage: `Offer rejected`
    });

    await addDoc(collection(db, 'chats', thread.id, 'messages'), {
      senderId: profile.uid,
      text: `❌ I've rejected the offer.`,
      timestamp: new Date().toISOString()
    });
  };

  if (!thread) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="max-w-3xl mx-auto h-[75vh] flex flex-col"
    >
      <Card className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={onBack} className="p-2"><ArrowLeft /></Button>
            <div>
              <h3 className="font-bold">{product ? product.name : 'Negotiation'}</h3>
              <p className="text-xs text-gray-400">{product ? `Original Price: ₹${product.price}` : 'Negotiating...'}</p>
            </div>
          </div>
          
          <div className="flex gap-2">
            {!thread.offerStatus || thread.offerStatus === 'rejected' ? (
              <Button size="sm" onClick={() => setShowOfferInput(!showOfferInput)}>
                {showOfferInput ? 'Cancel' : 'Make Offer'}
              </Button>
            ) : thread.offerStatus === 'pending' ? (
              thread.offeredBy === profile.uid ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-orange-500 animate-pulse">Offer Pending: ₹{thread.offerPrice}</span>
                  <Button size="sm" variant="outline" onClick={handleRejectOffer}>Cancel</Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <span className="text-xs font-bold flex items-center mr-2">Offer: ₹{thread.offerPrice}</span>
                  <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={handleAcceptOffer}>Accept</Button>
                  <Button size="sm" variant="danger" onClick={handleRejectOffer}>Reject</Button>
                </div>
              )
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded-lg border border-green-100">
                  Accepted: ₹{thread.offerPrice}
                </span>
                {profile.role === 'buyer' && product && product.status === 'available' && (
                  <Button size="sm" className="bg-blue-600" onClick={() => onBuy(product, thread.offerPrice!)}>
                    Buy Now
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Offer Input Overlay */}
        <AnimatePresence>
          {showOfferInput && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-blue-50 p-4 border-b border-blue-100 flex gap-3 items-end overflow-hidden"
            >
              <div className="flex-1">
                <Input 
                  label="Your Price Quote (₹)" 
                  type="number" 
                  value={offerInput} 
                  onChange={e => setOfferInput(e.target.value)}
                  placeholder="Enter amount..."
                />
              </div>
              <Button onClick={handleMakeOffer} disabled={!offerInput}>Send Quote</Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/50">
          {messages.map((msg) => (
            <div key={msg.id} className={cn(
              "flex flex-col max-w-[80%]",
              msg.senderId === profile.uid ? "ml-auto items-end" : "mr-auto items-start"
            )}>
              <div className={cn(
                "px-4 py-2 rounded-2xl shadow-sm",
                msg.senderId === profile.uid ? "bg-blue-600 text-white rounded-tr-none" : "bg-white text-gray-800 rounded-tl-none",
                msg.text.startsWith('📢') && "bg-orange-50 text-orange-800 border border-orange-100",
                msg.text.startsWith('✅') && "bg-green-50 text-green-800 border border-green-100",
                msg.text.startsWith('❌') && "bg-red-50 text-red-800 border border-red-100"
              )}>
                {msg.text}
              </div>
              <span className="text-[10px] text-gray-400 mt-1">
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>

        {/* Message Input */}
        <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-gray-100 flex gap-2">
          <input 
            type="text"
            placeholder="Type your message..."
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            className="flex-1 px-4 py-2 rounded-xl bg-gray-100 border-none focus:ring-2 focus:ring-blue-500/20 outline-none"
          />
          <Button type="submit" className="p-2 rounded-xl">
            <Send className="w-5 h-5" />
          </Button>
        </form>
      </Card>
    </motion.div>
  );
}

function DeliveryView({ profile, showNotification }: { profile: UserProfile, showNotification: (m: string, t?: 'success' | 'error') => void }) {
  const [availableOrders, setAvailableOrders] = useState<Order[]>([]);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);

  useEffect(() => {
    // Available orders (pending)
    const q = query(collection(db, 'orders'), where('status', '==', 'pending'));
    const unsubscribeAvailable = onSnapshot(q, (snapshot) => {
      const allOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      allOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setAvailableOrders(allOrders.filter(o => !o.rejectedBy?.includes(profile.uid)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    });

    // Active orders (accepted or picked_up)
    const activeQ = query(
      collection(db, 'orders'), 
      where('deliveryPartnerId', '==', profile.uid)
    );
    const unsubscribeActive = onSnapshot(activeQ, (snapshot) => {
      const allOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setActiveOrders(allOrders.filter(o => ['accepted', 'picked_up'].includes(o.status)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    });

    return () => {
      unsubscribeAvailable();
      unsubscribeActive();
    };
  }, [profile.uid]);

  const handleAcceptOrder = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'accepted',
        deliveryPartnerId: profile.uid
      });
      showNotification("Order accepted! Please head to the pickup location.");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      showNotification("Failed to accept order.", 'error');
    }
  };

  const handleUpdateStatus = async (orderId: string, newStatus: 'picked_up' | 'delivered') => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: newStatus
      });
      showNotification(`Order marked as ${newStatus.replace('_', ' ')}!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      showNotification("Failed to update status.", 'error');
    }
  };

  const handleRejectOrder = async (orderId: string) => {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await getDoc(orderRef);
      if (orderSnap.exists()) {
        const currentRejectedBy = orderSnap.data().rejectedBy || [];
        await updateDoc(orderRef, {
          rejectedBy: [...currentRejectedBy, profile.uid]
        });
        showNotification("Order hidden from your dashboard.");
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      showNotification("Failed to reject order.", 'error');
    }
  };

  return (
    <div className="space-y-12">
      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-bold">Active Deliveries</h2>
          <p className="text-gray-500">Manage your ongoing delivery tasks.</p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {activeOrders.length === 0 ? (
            <Card className="p-8 text-center md:col-span-2 border-dashed border-2 bg-transparent">
              <p className="text-gray-400">No active deliveries. Accept a request below.</p>
            </Card>
          ) : (
            activeOrders.map(order => (
              <Card key={order.id} className="p-6 space-y-6 border-blue-100 bg-blue-50/30">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-blue-600 text-white text-[10px] font-bold rounded-full uppercase tracking-widest">
                    {order.status.replace('_', ' ')}
                  </span>
                  <span className="font-bold text-gray-400 text-sm">#ORD-{order.id.slice(0,6)}</span>
                </div>

                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-3 h-3 rounded-full bg-blue-600" />
                      <div className="w-0.5 flex-1 bg-blue-200 my-1" />
                      <div className="w-3 h-3 rounded-full bg-orange-600" />
                    </div>
                    <div className="flex-1 space-y-4">
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Pickup</p>
                        <p className="font-medium">{order.pickupLocation}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Drop</p>
                        <p className="font-medium">{order.dropLocation}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-blue-100">
                  {order.status === 'accepted' ? (
                    <Button className="w-full py-3" onClick={() => handleUpdateStatus(order.id, 'picked_up')}>
                      <Package className="w-5 h-5" />
                      Mark as Picked Up
                    </Button>
                  ) : (
                    <Button className="w-full py-3 bg-green-600 hover:bg-green-700" onClick={() => handleUpdateStatus(order.id, 'delivered')}>
                      <CheckCircle2 className="w-5 h-5" />
                      Mark as Delivered
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      <div className="space-y-8">
        <div>
          <h2 className="text-3xl font-bold">New Requests</h2>
          <p className="text-gray-500">Available delivery requests in your area.</p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {availableOrders.length === 0 ? (
            <Card className="p-12 text-center md:col-span-2 space-y-4">
              <Truck className="w-16 h-16 text-gray-200 mx-auto" />
              <h3 className="text-xl font-bold">No active requests</h3>
              <p className="text-gray-400">Check back later for new delivery opportunities.</p>
            </Card>
          ) : (
            availableOrders.map(order => (
              <Card key={order.id} className="p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-orange-100 text-orange-600 text-xs font-bold rounded-full uppercase tracking-widest">New Request</span>
                  <span className="font-bold text-gray-400 text-sm">#ORD-{order.id.slice(0,6)}</span>
                </div>

                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-3 h-3 rounded-full bg-blue-600" />
                      <div className="w-0.5 flex-1 bg-gray-200 my-1" />
                      <div className="w-3 h-3 rounded-full bg-orange-600" />
                    </div>
                    <div className="flex-1 space-y-4">
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Pickup Location</p>
                        <p className="font-medium">{order.pickupLocation}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Drop Location</p>
                        <p className="font-medium">{order.dropLocation}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-400">Delivery Fee</p>
                    <p className="text-xl font-bold text-green-600">₹5.00</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => handleRejectOrder(order.id)}>Reject</Button>
                    <Button onClick={() => handleAcceptOrder(order.id)}>Accept</Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

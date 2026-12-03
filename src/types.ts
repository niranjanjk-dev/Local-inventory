export interface VaultItem {
  id: string;
  name: string;
  images: string[]; // Base64 data URLs or SVG URIs
  categoryId: string;
  subcategory?: string;
  quantity: number;
  minQuantity?: number;
  condition?: 'Mint / New' | 'Like New' | 'Good' | 'Fair' | 'Parts Only';
  brand?: string;
  modelNumber?: string;
  tags: string[];
  locationId?: string;
  locationPath?: string; // e.g. "Workshop → Shelf A → Drawer A3"
  purchaseDate?: string;
  purchasePrice?: number;
  datasheetUrl?: string;
  productUrl?: string;
  datasheetPdfName?: string;
  datasheetPdfData?: string;
  notes?: string;
  isFavorite: boolean;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
  isProcessingAI?: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string; // Lucide icon name
  color: string; // Tailwind color class or hex
  isCustom?: boolean;
  description?: string;
  parentId?: string | null; // For sub-collections
}

export interface StorageLocation {
  id: string;
  name: string;
  parentId?: string | null;
  path: string; // e.g. "Workshop → Shelf A → Drawer A3"
  description?: string;
  icon?: string;
  createdAt: number;
}

export interface QuantityLog {
  id: string;
  itemId: string;
  itemName: string;
  timestamp: number;
  previousQuantity: number;
  newQuantity: number;
  change: number; // e.g. +1, -1, +5
  reason?: string;
}

export type LoanType = 'lend' | 'borrow';
export type LoanStatus = 'active' | 'returned';

export interface LoanItemEntry {
  id: string;
  itemId?: string;
  name: string;
  quantity: number;
  image?: string;
}

export interface LoanRecord {
  id: string;
  type: LoanType;
  personName: string;
  personContact: string;
  items: LoanItemEntry[];
  lendDate: string; // YYYY-MM-DD, automatically set on creation
  returnDate?: string; // YYYY-MM-DD
  notes?: string;
  status: LoanStatus;
  returnedAt?: number;
  addedToInventory?: boolean;
  lastNotifiedDate?: string; // YYYY-MM-DD to avoid duplicate same-day alerts
  createdAt: number;
  updatedAt: number;
}

export type BomItemSource = 'inventory' | 'to_buy';

export interface ProjectBomItem {
  id: string;
  itemId?: string;
  wishlistItemId?: string;
  name: string;
  requiredQty: number;
  source: BomItemSource;
  estimatedPrice?: number;
  storeOrLink?: string;
  notes?: string;
  isAcquired?: boolean;
}

export type ProjectStatus = 'planning' | 'in_progress' | 'completed' | 'on_hold';

export interface Project {
  id: string;
  name: string;
  description?: string;
  status: ProjectStatus;
  bomItems: ProjectBomItem[];
  isStockAllocated?: boolean;
  allocatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type WishlistPriority = 'high' | 'medium' | 'low';

export interface WishlistItem {
  id: string;
  name: string;
  details?: string;
  reason: string;
  quantity: number;
  estimatedPrice?: number;
  priority: WishlistPriority;
  categoryId?: string;
  projectId?: string;
  storeOrLink?: string;
  isPurchased: boolean;
  purchasedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface VaultBackup {
  version: string;
  exportedAt: string;
  items: VaultItem[];
  categories: Category[];
  locations: StorageLocation[];
  loans?: LoanRecord[];
  projects?: Project[];
  wishlist?: WishlistItem[];
  quantityLogs?: unknown[];
}

export type NavigationTab = 'home' | 'collection' | 'add' | 'projects' | 'loans' | 'locations' | 'settings';

export type SortOption = 
  | 'newest' 
  | 'oldest' 
  | 'name_asc' 
  | 'name_desc' 
  | 'qty_desc' 
  | 'qty_asc' 
  | 'price_desc';

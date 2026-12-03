import React, { useState, useEffect, useCallback } from 'react';
import {
  VaultItem,
  Category,
  StorageLocation,
  NavigationTab,
  LoanRecord,
  LoanType,
  Project,
  ProjectBomItem,
  WishlistItem,
} from './types';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  getAllItems,
  saveItem,
  deleteItem,
  getAllCategories,
  saveCategory,
  deleteCategory,
  getAllLocations,
  saveLocation,
  deleteLocation,
  getAllLoans,
  saveLoan,
  deleteLoan,
  getAllProjects,
  saveProject,
  deleteProject,
  getAllWishlist,
  saveWishlistItem,
  deleteWishlistItem,
  exportVaultData,
  importVaultData,
  resetToSampleData,
  clearAllData,
} from './services/storage';

import { AndroidFrame } from './components/AndroidFrame';
import { BottomNavigation } from './components/BottomNavigation';
import { HomeScreen } from './components/HomeScreen';
import { CollectionScreen } from './components/CollectionScreen';
import { AddItemModal, AddItemPrefill } from './components/AddItemModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { LocationsScreen } from './components/LocationsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { AddCategoryModal } from './components/AddCategoryModal';
import { LoansScreen } from './components/LoansScreen';
import { LendBorrowModal } from './components/LendBorrowModal';
import { ProjectsScreen } from './components/ProjectsScreen';
import { BomCreatorModal } from './components/BomCreatorModal';
import { WishlistModal } from './components/WishlistModal';
import { QrScannerModal } from './components/QrScannerModal';
import { VaultyMascot } from './components/CuteIllustrations';
import { ThemeConfig, getSavedTheme, saveTheme, applyThemeToDOM } from './utils/theme';
import { scanItemWithAI } from './services/aiScan';
import { getOpenRouterApiKey } from './utils/apiKey';
import {
  checkAndNotifyDueLoans,
  getDueAndOverdueLoans,
  scheduleLoanReturnNotification,
  cancelLoanReturnNotification,
} from './services/notifications';
import { parseQrPayload } from './services/qrLabels';
import {
  exportInventoryCsv,
  parseInventoryCsvImport,
  OrderListEntry,
} from './services/csvService';
import { SAMPLE_IMAGES } from './data/sampleData';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export default function App() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<ThemeConfig>(getSavedTheme);

  // Apply theme immediately on load and on change
  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  const handleUpdateTheme = (newTheme: ThemeConfig) => {
    setTheme(newTheme);
    saveTheme(newTheme);
  };

  // Navigation & Modal State
  const [currentTab, setCurrentTab] = useState<NavigationTab>('home');
  const [selectedItem, setSelectedItem] = useState<VaultItem | null>(null);
  const [modalItemsContext, setModalItemsContext] = useState<VaultItem[] | null>(null);
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);
  const [addItemPrefill, setAddItemPrefill] = useState<AddItemPrefill | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
  const [collectionFilterCategory, setCollectionFilterCategory] = useState<string | undefined>();
  const [focusedLocationId, setFocusedLocationId] = useState<string | null>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);

  const [loanModalState, setLoanModalState] = useState<{
    open: boolean;
    type: LoanType;
    preselectedItem?: VaultItem | null;
    editingLoan?: LoanRecord | null;
  }>({ open: false, type: 'lend' });

  const [bomModalState, setBomModalState] = useState<{
    open: boolean;
    editingProject?: Project | null;
  }>({ open: false });

  const [wishlistModalState, setWishlistModalState] = useState<{
    open: boolean;
    editingItem?: WishlistItem | null;
  }>({ open: false });

  const handleSelectItem = (item: VaultItem, list?: VaultItem[]) => {
    setSelectedItem(item);
    setModalItemsContext(list || null);
  };

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(
    null
  );

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  };

  // Reload data from IndexedDB
  const reloadData = useCallback(async () => {
    try {
      const [
        fetchedItems,
        fetchedCategories,
        fetchedLocations,
        fetchedLoans,
        fetchedProjects,
        fetchedWishlist,
      ] = await Promise.all([
        getAllItems(),
        getAllCategories(),
        getAllLocations(),
        getAllLoans(),
        getAllProjects(),
        getAllWishlist(),
      ]);
      setItems(fetchedItems);
      setCategories(fetchedCategories);
      setLocations(fetchedLocations);
      setLoans(fetchedLoans);
      setProjects(fetchedProjects);
      setWishlist(fetchedWishlist);
    } catch (err) {
      console.error('Error loading vault data from IndexedDB:', err);
      showToast('Error loading local storage data', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadData();
  }, [reloadData]);

  // Check for return-date notifications on load, visibility focus, and periodic tick
  useEffect(() => {
    if (loading || loans.length === 0) return;

    const runCheck = async () => {
      try {
        const newlyAlerted = await checkAndNotifyDueLoans(loans, saveLoan);
        if (newlyAlerted.length > 0) {
          const refreshed = await getAllLoans();
          setLoans(refreshed);
          const first = newlyAlerted[0];
          showToast(
            newlyAlerted.length === 1
              ? `Return reminder: ${first.personName} (${first.items.map((i) => i.name).join(', ')})`
              : `${newlyAlerted.length} return reminders due today!`,
            'error'
          );
        }
      } catch (err) {
        console.error('Return notification check failed:', err);
      }
    };

    runCheck();
    const interval = setInterval(runCheck, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runCheck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loading, loans]);

  // Handle Bottom Nav click
  const handleTabChange = (tab: NavigationTab) => {
    if (tab === 'add') {
      setEditingItem(null);
      setAddItemPrefill(null);
      setIsAddModalOpen(true);
    } else {
      if (tab === 'collection') {
        setCollectionFilterCategory(undefined);
      }
      setCurrentTab(tab);
    }
  };

  // Item CRUD
  const handleSaveItem = async (itemToSave: VaultItem, backgroundScanImage?: string) => {
    try {
      await saveItem(itemToSave);
      await reloadData();
      setIsAddModalOpen(false);
      setEditingItem(null);
      if (selectedItem?.id === itemToSave.id) {
        setSelectedItem(itemToSave);
      }
      showToast(editingItem ? 'Item updated successfully!' : (backgroundScanImage ? 'Item saved! AI scanning in background...' : 'Added to your Vault!'));

      if (backgroundScanImage && itemToSave.isProcessingAI) {
        // Run AI Scan in background
        const apiKey = getOpenRouterApiKey();
        if (apiKey) {
          // Use a non-blocking IIFE to perform the background work
          (async () => {
            try {
              // Ensure we have latest categories
              const currentCats = await getAllCategories();
              const result = await scanItemWithAI(backgroundScanImage, currentCats, apiKey);
              
              const updatedItem: VaultItem = {
                ...itemToSave,
                name: result.name,
                brand: result.brand || itemToSave.brand,
                modelNumber: result.modelNumber || itemToSave.modelNumber,
                condition: result.condition || itemToSave.condition,
                tags: result.tags?.length ? Array.from(new Set([...itemToSave.tags, ...result.tags])) : itemToSave.tags,
                notes: result.notes || itemToSave.notes,
                quantity: result.quantity !== undefined ? result.quantity : itemToSave.quantity,
                isProcessingAI: false,
              };

              // Category mapping/creation
              let resolvedCategoryId = itemToSave.categoryId;
              const topLevelCategories = currentCats.filter((c) => !c.parentId);
              const normalise = (s: string) => s.toLowerCase().trim();
              const existingTopCat = topLevelCategories.find((c) => normalise(c.name) === normalise(result.categoryName));

              if (existingTopCat) {
                resolvedCategoryId = existingTopCat.id;
              } else if (result.isNewCategory) {
                const newCat: Category = {
                  id: `cat_ai_${Date.now()}`,
                  name: result.categoryName,
                  icon: result.categoryIcon || 'Package',
                  color: 'pattern-solid-zinc-600',
                  isCustom: true,
                  description: `AI-created category for ${result.categoryName}`,
                };
                await saveCategory(newCat);
                resolvedCategoryId = newCat.id;
              }
              updatedItem.categoryId = resolvedCategoryId;

              // Subcategory mapping/creation
              if (result.subcategoryName) {
                const existingSub = currentCats.find(
                  (c) => c.parentId === resolvedCategoryId && normalise(c.name) === normalise(result.subcategoryName!)
                );
                if (existingSub) {
                  updatedItem.subcategory = existingSub.name;
                } else if (result.isNewSubcategory) {
                  const parentCat = currentCats.find((c) => c.id === resolvedCategoryId);
                  const newSub: Category = {
                    id: `cat_ai_sub_${Date.now()}`,
                    name: result.subcategoryName,
                    parentId: resolvedCategoryId,
                    icon: parentCat?.icon || 'Package',
                    color: parentCat?.color || 'pattern-solid-zinc-400',
                    isCustom: true,
                  };
                  await saveCategory(newSub);
                  updatedItem.subcategory = newSub.name;
                } else {
                  updatedItem.subcategory = result.subcategoryName;
                }
              }

              await saveItem(updatedItem);
              await reloadData();
              showToast(`AI finished filling details for "${updatedItem.name}"`);
            } catch (err: any) {
              console.error('Background AI scan failed:', err);
              // Save the item without the processing flag so it doesn't spin forever
              await saveItem({ ...itemToSave, isProcessingAI: false });
              await reloadData();
              showToast(`Background scan failed: ${err.message}`, 'error');
            }
          })();
        }
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save item locally', 'error');
    }
  };

  const handleDeleteItem = async (itemToDelete: VaultItem) => {
    try {
      await deleteItem(itemToDelete.id);
      await reloadData();
      setSelectedItem(null);
      showToast(`Removed "${itemToDelete.name}"`);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete item', 'error');
    }
  };

  const handleUpdateQuantity = async (item: VaultItem, delta: number) => {
    const prevQty = item.quantity;
    const newQty = Math.max(0, prevQty + delta);
    if (newQty === prevQty) return;

    const updatedItem: VaultItem = {
      ...item,
      quantity: newQty,
      updatedAt: Date.now(),
      lastUsedAt: delta < 0 ? Date.now() : item.lastUsedAt,
    };

    try {
      await saveItem(updatedItem);
      await reloadData();
      if (selectedItem?.id === item.id) {
        setSelectedItem(updatedItem);
      }
      showToast(
        delta > 0
          ? `Stock increased to ${newQty} (+${delta})`
          : `Stock decreased to ${newQty} (${delta})`
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to update quantity', 'error');
    }
  };

  // Category CRUD
  const handleAddCategory = async (newCategory: Category) => {
    try {
      await saveCategory(newCategory);
      await reloadData();
      showToast(`Category "${newCategory.name}" created!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to add category', 'error');
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    try {
      await deleteCategory(catId);
      await reloadData();
      showToast('Category deleted');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete category', 'error');
    }
  };

  // Location CRUD
  const handleAddLocation = async (name: string, parentId?: string, description?: string) => {
    try {
      const parentLoc = parentId ? locations.find((l) => l.id === parentId) : null;
      const path = parentLoc ? `${parentLoc.path} → ${name}` : name;
      const newLoc: StorageLocation = {
        id: `loc_${Date.now()}`,
        name,
        parentId: parentId || null,
        path,
        description,
        createdAt: Date.now(),
      };
      await saveLocation(newLoc);
      await reloadData();
      showToast(`Location "${newLoc.name}" saved!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to save location', 'error');
    }
  };

  const handleEditLocation = async (id: string, name: string, parentId?: string, description?: string) => {
    try {
      const parentLoc = parentId ? locations.find((l) => l.id === parentId) : null;
      const newPath = parentLoc ? `${parentLoc.path} → ${name}` : name;
      
      const locToEdit = locations.find((l) => l.id === id);
      if (!locToEdit) return;

      const oldPath = locToEdit.path;

      const updatedLoc: StorageLocation = {
        ...locToEdit,
        name,
        parentId: parentId || null,
        path: newPath,
        description: description || undefined,
      };
      await saveLocation(updatedLoc);

      const itemsToUpdate = items.filter((i) => i.locationId === id);
      for (const item of itemsToUpdate) {
        await saveItem({ ...item, locationPath: newPath });
      }

      const prefix = oldPath + ' → ';
      const newPrefix = newPath + ' → ';
      const childLocations = locations.filter((l) => l.path.startsWith(prefix));
      for (const child of childLocations) {
        const childNewPath = child.path.replace(prefix, newPrefix);
        await saveLocation({ ...child, path: childNewPath });
        
        const childItems = items.filter((i) => i.locationId === child.id);
        for (const item of childItems) {
          await saveItem({ ...item, locationPath: childNewPath });
        }
      }

      await reloadData();
      showToast(`Location updated!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to update location', 'error');
    }
  };

  const handleDeleteLocation = async (locId: string) => {
    try {
      await deleteLocation(locId);
      await reloadData();
      showToast('Location removed');
    } catch (err) {
      console.error(err);
      showToast('Failed to remove location', 'error');
    }
  };

  // Backup & Restore
  const handleExportBackup = async () => {
    try {
      const { blob, base64 } = await exportVaultData();
      const fileName = `myvault-backup-${new Date().toISOString().split('T')[0]}.zip`;

      if (Capacitor.isNativePlatform()) {
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: Directory.Cache
        });
        await Share.share({
          title: 'Export Backup',
          url: savedFile.uri,
          dialogTitle: 'Share or Save Backup'
        });
        showToast('Backup exported successfully!');
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast('Backup downloaded successfully!');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to export backup', 'error');
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const res = await importVaultData(file);
      await reloadData();
      showToast(`Restored ${res.itemsCount} items from backup!`);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Failed to restore backup file', 'error');
    }
  };

  const handleResetSampleData = async () => {
    try {
      await resetToSampleData();
      await reloadData();
      showToast('Sample items restored!');
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearAllData = async () => {
    try {
      await clearAllData();
      await reloadData();
      showToast('All vault items cleared');
    } catch (err) {
      console.error(err);
    }
  };

  // Quick navigation from Location view or Home
  const handleNavigateToCollectionWithLocation = (locId: string) => {
    setCurrentTab('collection');
  };

  // Shared helper to adjust Vault stock when lending/returning/deleting loans
  const applyLoanStockAdjustment = async (
    loan: LoanRecord,
    direction: 1 | -1
  ) => {
    const currentItems = await getAllItems();
    const now = Date.now();
    for (const entry of loan.items) {
      if (!entry.itemId) continue;
      const target = currentItems.find((i) => i.id === entry.itemId);
      if (!target) continue;
      const nextQty = Math.max(0, target.quantity + direction * entry.quantity);
      await saveItem({
        ...target,
        quantity: nextQty,
        updatedAt: now,
        lastUsedAt: direction < 0 ? now : target.lastUsedAt,
      });
    }
  };

  // Borrow & Lend CRUD
  const handleSaveLoan = async (
    loanToSave: LoanRecord,
    options?: { addToVaultIfBorrowed?: boolean }
  ) => {
    try {
      const prevLoan = loanModalState.editingLoan;

      // Reverse previous active stock adjustment when editing
      if (prevLoan && prevLoan.status === 'active') {
        if (prevLoan.type === 'lend') {
          await applyLoanStockAdjustment(prevLoan, 1);
        } else if (prevLoan.type === 'borrow' && prevLoan.addedToInventory) {
          await applyLoanStockAdjustment(prevLoan, -1);
        }
      }

      let finalLoan = { ...loanToSave };

      if (finalLoan.status === 'active') {
        if (finalLoan.type === 'lend') {
          await applyLoanStockAdjustment(finalLoan, -1);
        } else if (finalLoan.type === 'borrow' && options?.addToVaultIfBorrowed) {
          const currentItems = await getAllItems();
          const now = Date.now();
          const updatedEntries = [];

          for (const entry of finalLoan.items) {
            if (entry.itemId) {
              const existing = currentItems.find((i) => i.id === entry.itemId);
              if (existing) {
                await saveItem({
                  ...existing,
                  quantity: existing.quantity + entry.quantity,
                  updatedAt: now,
                });
              }
              updatedEntries.push(entry);
            } else {
              const newItemId = `item_borrow_${now}_${Math.random().toString(36).slice(2, 6)}`;
              const newVaultItem: VaultItem = {
                id: newItemId,
                name: entry.name,
                images: [SAMPLE_IMAGES.arduino],
                categoryId: categories[0]?.id || 'cat_misc',
                quantity: entry.quantity,
                tags: ['borrowed'],
                notes: `Borrowed from ${finalLoan.personName}${finalLoan.personContact ? ` (${finalLoan.personContact})` : ''}`,
                isFavorite: false,
                createdAt: now,
                updatedAt: now,
              };
              await saveItem(newVaultItem);
              updatedEntries.push({ ...entry, itemId: newItemId });
            }
          }
          finalLoan = { ...finalLoan, items: updatedEntries, addedToInventory: true };
        }
      }

      await saveLoan(finalLoan);
      await scheduleLoanReturnNotification(finalLoan);
      await reloadData();
      setLoanModalState({ open: false, type: 'lend' });
      showToast(
        prevLoan
          ? 'Loan record updated!'
          : finalLoan.type === 'lend'
            ? `Lent to ${finalLoan.personName}`
            : `Borrowed from ${finalLoan.personName}`
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to save borrow/lend record', 'error');
    }
  };

  const handleMarkLoanReturned = async (loan: LoanRecord) => {
    if (loan.status === 'returned') return;
    try {
      if (loan.type === 'lend') {
        await applyLoanStockAdjustment(loan, 1);
      } else if (loan.type === 'borrow' && loan.addedToInventory) {
        await applyLoanStockAdjustment(loan, -1);
      }
      await saveLoan({
        ...loan,
        status: 'returned',
        returnedAt: Date.now(),
        updatedAt: Date.now(),
      });
      await cancelLoanReturnNotification(loan.id);
      await reloadData();
      showToast(`Marked returned from ${loan.personName}!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to update loan status', 'error');
    }
  };

  const handleDeleteLoan = async (loan: LoanRecord) => {
    try {
      if (loan.status === 'active') {
        if (loan.type === 'lend') {
          await applyLoanStockAdjustment(loan, 1);
        } else if (loan.type === 'borrow' && loan.addedToInventory) {
          await applyLoanStockAdjustment(loan, -1);
        }
      }
      await deleteLoan(loan.id);
      await cancelLoanReturnNotification(loan.id);
      await reloadData();
      showToast('Record removed');
    } catch (err) {
      console.error(err);
      showToast('Failed to delete record', 'error');
    }
  };

  // Projects & BOM CRUD
  const handleSaveProject = async (project: Project) => {
    try {
      await saveProject(project);
      await reloadData();
      setBomModalState({ open: false });
      showToast(`Project "${project.name}" saved!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to save project BOM', 'error');
    }
  };

  const handleDeleteProject = async (project: Project) => {
    try {
      await deleteProject(project.id);
      await reloadData();
      showToast(`Removed project "${project.name}"`);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete project', 'error');
    }
  };

  const handleToggleProjectStockAllocation = async (project: Project) => {
    try {
      const direction = project.isStockAllocated ? 1 : -1;
      const currentItems = await getAllItems();
      const now = Date.now();

      for (const bom of project.bomItems) {
        if (bom.source !== 'inventory' || !bom.itemId) continue;
        const target = currentItems.find((i) => i.id === bom.itemId);
        if (!target) continue;
        const nextQty = Math.max(0, target.quantity + direction * bom.requiredQty);
        await saveItem({
          ...target,
          quantity: nextQty,
          updatedAt: now,
          lastUsedAt: direction < 0 ? now : target.lastUsedAt,
        });
      }

      await saveProject({
        ...project,
        isStockAllocated: !project.isStockAllocated,
        allocatedAt: !project.isStockAllocated ? now : undefined,
        status:
          !project.isStockAllocated && project.status === 'planning'
            ? 'in_progress'
            : project.status,
        updatedAt: now,
      });

      await reloadData();
      showToast(
        project.isStockAllocated
          ? `Restored BOM stock for "${project.name}"`
          : `Deducted needed stock for "${project.name}"!`
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to update project stock allocation', 'error');
    }
  };

  const handleDuplicateProject = async (project: Project) => {
    try {
      const now = Date.now();
      const copy: Project = {
        ...project,
        id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${project.name} (Copy)`,
        status: 'planning',
        isStockAllocated: false,
        allocatedAt: undefined,
        bomItems: project.bomItems.map((b, idx) => ({
          ...b,
          id: `bom_copy_${now}_${idx}`,
          isAcquired: false,
        })),
        createdAt: now,
        updatedAt: now,
      };
      await saveProject(copy);
      await reloadData();
      showToast(`Duplicated "${project.name}"`);
    } catch (err) {
      console.error(err);
      showToast('Failed to duplicate project', 'error');
    }
  };

  const handleReceiveOrderEntry = async (entry: OrderListEntry) => {
    try {
      if (entry.source === 'low_stock' && entry.vaultItemId) {
        const target = items.find((i) => i.id === entry.vaultItemId);
        if (target) {
          await saveItem({
            ...target,
            quantity: target.quantity + entry.quantity,
            updatedAt: Date.now(),
          });
          await reloadData();
          showToast(`Restocked ${target.name} (+${entry.quantity})`);
        }
        return;
      }

      if (entry.source === 'bom' && entry.projectId && entry.bomItemId) {
        const proj = projects.find((p) => p.id === entry.projectId);
        if (proj) {
          await saveProject({
            ...proj,
            bomItems: proj.bomItems.map((b) =>
              b.id === entry.bomItemId ? { ...b, isAcquired: true } : b
            ),
            updatedAt: Date.now(),
          });
        }
        await reloadData();
        setEditingItem(null);
        setAddItemPrefill({
          name: entry.name,
          quantity: entry.quantity,
          price: entry.estimatedPrice,
          productUrl:
            entry.storeOrLink && /^https?:\/\//i.test(entry.storeOrLink)
              ? entry.storeOrLink
              : undefined,
          notes: entry.context,
        });
        setIsAddModalOpen(true);
        return;
      }

      if (entry.source === 'wishlist' && entry.wishlistId) {
        const w = wishlist.find((item) => item.id === entry.wishlistId);
        if (w) {
          await saveWishlistItem({
            ...w,
            isPurchased: true,
            purchasedAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
        await reloadData();
        setEditingItem(null);
        setAddItemPrefill({
          name: entry.name,
          quantity: entry.quantity,
          price: entry.estimatedPrice,
          categoryId: entry.categoryId,
          productUrl:
            entry.storeOrLink && /^https?:\/\//i.test(entry.storeOrLink)
              ? entry.storeOrLink
              : undefined,
          notes: entry.context,
        });
        setIsAddModalOpen(true);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to process received item', 'error');
    }
  };

  // CSV Export / Import
  const handleExportCsv = async () => {
    try {
      await exportInventoryCsv(items, categories);
      showToast('Inventory CSV exported!');
    } catch (err) {
      console.error(err);
      showToast('Failed to export CSV', 'error');
    }
  };

  const handleImportCsv = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseInventoryCsvImport(text, categories, locations);
      for (const cat of parsed.newCategories) {
        await saveCategory(cat);
      }
      for (const loc of parsed.newLocations) {
        await saveLocation(loc);
      }
      for (const item of parsed.items) {
        await saveItem(item);
      }
      await reloadData();
      showToast(`Imported ${parsed.items.length} components from CSV!`);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Failed to import CSV file', 'error');
    }
  };

  // QR Scan Result Handler
  const handleQrDetected = (rawPayload: string) => {
    setIsQrScannerOpen(false);
    const parsed = parseQrPayload(rawPayload);

    if (!parsed) {
      showToast(`Scanned: ${rawPayload}`, 'error');
      return;
    }

    if (parsed.type === 'location') {
      const loc = locations.find((l) => l.id === parsed.id);
      if (loc) {
        setFocusedLocationId(loc.id);
        setCurrentTab('locations');
        showToast(`Opened location "${loc.name}"`);
      } else {
        showToast('Location QR not found in local vault', 'error');
      }
      return;
    }

    if (parsed.type === 'item') {
      const item = items.find((i) => i.id === parsed.id);
      if (item) {
        setSelectedItem(item);
        showToast(`Opened "${item.name}"`);
      } else {
        showToast('Component QR not found in local vault', 'error');
      }
    }
  };

  const handleSaveToWishlistFromBom = async (
    bomItem: ProjectBomItem,
    project: Project
  ) => {
    try {
      const now = Date.now();
      const wish: WishlistItem = {
        id: `wish_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: bomItem.name,
        details: bomItem.notes,
        reason: `Required for project: ${project.name}`,
        quantity: bomItem.requiredQty,
        estimatedPrice: bomItem.estimatedPrice,
        priority: 'medium',
        projectId: project.id,
        storeOrLink: bomItem.storeOrLink,
        isPurchased: false,
        createdAt: now,
        updatedAt: now,
      };
      await saveWishlistItem(wish);

      const updatedProject: Project = {
        ...project,
        bomItems: project.bomItems.map((b) =>
          b.id === bomItem.id ? { ...b, wishlistItemId: wish.id } : b
        ),
        updatedAt: now,
      };
      await saveProject(updatedProject);
      await reloadData();
      showToast(`Added "${bomItem.name}" to Wishlist!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to add to wishlist', 'error');
    }
  };

  // Wishlist CRUD
  const handleSaveWishlistItem = async (item: WishlistItem) => {
    try {
      await saveWishlistItem(item);
      await reloadData();
      setWishlistModalState({ open: false });
      showToast(`Saved "${item.name}" to Wishlist!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to save wishlist item', 'error');
    }
  };

  const handleDeleteWishlistItem = async (item: WishlistItem) => {
    try {
      await deleteWishlistItem(item.id);
      await reloadData();
      showToast(`Removed "${item.name}" from Wishlist`);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete wishlist item', 'error');
    }
  };

  const handleToggleWishlistPurchased = async (item: WishlistItem) => {
    try {
      const nextPurchased = !item.isPurchased;
      await saveWishlistItem({
        ...item,
        isPurchased: nextPurchased,
        purchasedAt: nextPurchased ? Date.now() : undefined,
        updatedAt: Date.now(),
      });
      await reloadData();
      showToast(
        nextPurchased
          ? `Marked "${item.name}" as bought!`
          : `Moved "${item.name}" back to wishlist`
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to update wishlist item', 'error');
    }
  };

  const lowStockCount = items.filter(
    (i) => i.minQuantity !== undefined && i.quantity <= i.minQuantity
  ).length;

  const { dueToday, overdue } = getDueAndOverdueLoans(loans);
  const dueLoansCount = dueToday.length + overdue.length;
  const activeLoansCount = loans.filter((l) => l.status === 'active').length;

  return (
    <AndroidFrame>
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          id="toast-notification-banner"
          className={`fixed top-12 inset-x-4 max-w-sm mx-auto z-50 px-4 py-3 rounded-2xl border flex items-center gap-2.5 transition-all ${
            toastMessage.type === 'error'
              ? 'bg-rose-900 text-white border-rose-700'
              : 'bg-zinc-900 text-white border-zinc-700'
          }`}
        >
          {toastMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          )}
          <span className="text-xs font-bold">{toastMessage.text}</span>
        </div>
      )}

      {/* Main Tab Views */}
      {loading ? (
        <div className="flex flex-col items-center justify-center flex-1 min-h-[60vh] space-y-3">
          <VaultyMascot size={72} className="animate-bounce" />
          <p className="text-sm font-bold text-zinc-600">Opening your local vault...</p>
        </div>
      ) : (
        <main className="flex-1 w-full">
          {currentTab === 'home' && (
            <HomeScreen
              items={items}
              categories={categories}
              loans={loans}
              projects={projects}
              wishlist={wishlist}
              onSelectItem={handleSelectItem}
              onNavigateTab={handleTabChange}
              onSelectCategory={(catId) => {
                setCollectionFilterCategory(catId);
                setCurrentTab('collection');
              }}
              onUpdateQuantity={handleUpdateQuantity}
              onOpenAddCategory={() => setIsAddCategoryModalOpen(true)}
              onOpenLendBorrow={(type) =>
                setLoanModalState({ open: true, type, preselectedItem: null })
              }
              onOpenQrScanner={() => setIsQrScannerOpen(true)}
            />
          )}

          {currentTab === 'collection' && (
            <CollectionScreen
              items={items}
              categories={categories}
              locations={locations}
              selectedCategoryId={collectionFilterCategory}
              onSelectItem={handleSelectItem}
              onUpdateQuantity={handleUpdateQuantity}
              onAddNew={() => {
                setEditingItem(null);
                setAddItemPrefill(null);
                setIsAddModalOpen(true);
              }}
              onOpenAddCategory={() => setIsAddCategoryModalOpen(true)}
              onDeleteCategory={handleDeleteCategory}
              onAddCategory={handleAddCategory}
              onOpenLend={() =>
                setLoanModalState({ open: true, type: 'lend', preselectedItem: null })
              }
              onOpenSettings={() => setCurrentTab('settings')}
              onOpenQrScanner={() => setIsQrScannerOpen(true)}
            />
          )}

          {currentTab === 'projects' && (
            <ProjectsScreen
              items={items}
              categories={categories}
              projects={projects}
              wishlist={wishlist}
              activeLoansCount={activeLoansCount}
              onOpenNewProject={() =>
                setBomModalState({ open: true, editingProject: null })
              }
              onEditProject={(project) =>
                setBomModalState({ open: true, editingProject: project })
              }
              onDeleteProject={handleDeleteProject}
              onUpdateProject={handleSaveProject}
              onToggleProjectStockAllocation={handleToggleProjectStockAllocation}
              onDuplicateProject={handleDuplicateProject}
              onOpenNewWishlist={() =>
                setWishlistModalState({ open: true, editingItem: null })
              }
              onEditWishlist={(item) =>
                setWishlistModalState({ open: true, editingItem: item })
              }
              onDeleteWishlist={handleDeleteWishlistItem}
              onToggleWishlistPurchased={handleToggleWishlistPurchased}
              onAddPurchasedToVault={(prefill) => {
                setEditingItem(null);
                setAddItemPrefill(prefill);
                setIsAddModalOpen(true);
              }}
              onSaveToWishlistFromBom={handleSaveToWishlistFromBom}
              onReceiveOrderEntry={handleReceiveOrderEntry}
              onOpenLoans={() => setCurrentTab('loans')}
              onOpenSettings={() => setCurrentTab('settings')}
              onCopySuccess={(msg) => showToast(msg)}
            />
          )}

          {currentTab === 'loans' && (
            <LoansScreen
              loans={loans}
              onBack={() => setCurrentTab('home')}
              onOpenNewLoan={(type) =>
                setLoanModalState({ open: true, type, preselectedItem: null })
              }
              onEditLoan={(loan) =>
                setLoanModalState({
                  open: true,
                  type: loan.type,
                  editingLoan: loan,
                })
              }
              onMarkReturned={handleMarkLoanReturned}
              onDeleteLoan={handleDeleteLoan}
            />
          )}

          {currentTab === 'locations' && (
            <LocationsScreen
              locations={locations}
              items={items}
              categories={categories}
              focusedLocationId={focusedLocationId}
              onAddLocation={handleAddLocation}
              onEditLocation={handleEditLocation}
              onDeleteLocation={handleDeleteLocation}
              onSelectItem={handleSelectItem}
              onNavigateToCollection={handleNavigateToCollectionWithLocation}
              onOpenSettings={() => setCurrentTab('settings')}
              onOpenQrScanner={() => setIsQrScannerOpen(true)}
              onNotify={(msg) => showToast(msg)}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsScreen
              items={items}
              categories={categories}
              locations={locations}
              theme={theme}
              onUpdateTheme={handleUpdateTheme}
              onAddCategory={handleAddCategory}
              onDeleteCategory={handleDeleteCategory}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onExportCsv={handleExportCsv}
              onImportCsv={handleImportCsv}
              onResetSampleData={handleResetSampleData}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>
      )}

      {/* Bottom Navigation */}
      <BottomNavigation
        currentTab={currentTab}
        onTabChange={handleTabChange}
        lowStockCount={lowStockCount}
        projectsBadgeCount={dueLoansCount}
      />

      {/* Add / Edit Item Modal */}
      {(isAddModalOpen || editingItem) && (
        <AddItemModal
          categories={categories}
          locations={locations}
          existingItems={items}
          initialItem={editingItem}
          prefill={addItemPrefill}
          onSave={(itemToSave, bgImg) => {
            setAddItemPrefill(null);
            handleSaveItem(itemToSave, bgImg);
          }}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingItem(null);
            setAddItemPrefill(null);
          }}
          onAddCategory={handleAddCategory}
          onSelectExistingItem={(existing) => {
            setIsAddModalOpen(false);
            setEditingItem(null);
            setAddItemPrefill(null);
            setSelectedItem(existing);
          }}
        />
      )}

      {/* Item Detail Modal */}
      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          allItems={modalItemsContext && modalItemsContext.length > 0 ? modalItemsContext : items}
          onNavigateItem={(newItem) => setSelectedItem(newItem)}
          categories={categories}
          onClose={() => {
            setSelectedItem(null);
            setModalItemsContext(null);
          }}
          onEdit={(item) => {
            setSelectedItem(null);
            setModalItemsContext(null);
            setEditingItem(item);
          }}
          onDelete={handleDeleteItem}
          onUpdateQuantity={handleUpdateQuantity}
          onSelectLocation={() => {
            setSelectedItem(null);
            setModalItemsContext(null);
            setCurrentTab('locations');
          }}
          onLendItem={(item) => {
            setSelectedItem(null);
            setModalItemsContext(null);
            setLoanModalState({
              open: true,
              type: 'lend',
              preselectedItem: item,
            });
          }}
          onDuplicateItem={(item) => {
            setSelectedItem(null);
            setModalItemsContext(null);
            setEditingItem(null);
            setAddItemPrefill({
              name: `${item.name} (Copy)`,
              quantity: 1,
              price: item.purchasePrice,
              notes: item.notes,
              categoryId: item.categoryId,
              subcategory: item.subcategory,
              minQuantity: item.minQuantity,
              condition: item.condition,
              brand: item.brand,
              modelNumber: item.modelNumber,
              tags: item.tags,
              locationId: item.locationId,
              datasheetUrl: item.datasheetUrl,
              productUrl: item.productUrl,
            });
            setIsAddModalOpen(true);
          }}
        />
      )}

      {/* QR Scanner Modal */}
      {isQrScannerOpen && (
        <QrScannerModal
          onDetected={handleQrDetected}
          onClose={() => setIsQrScannerOpen(false)}
        />
      )}

      {/* Lend / Borrow Modal */}
      {loanModalState.open && (
        <LendBorrowModal
          items={items}
          categories={categories}
          initialType={loanModalState.type}
          preselectedItem={loanModalState.preselectedItem}
          editingLoan={loanModalState.editingLoan}
          onSave={handleSaveLoan}
          onClose={() => setLoanModalState({ open: false, type: 'lend' })}
        />
      )}

      {/* Project BOM Creator Modal */}
      {bomModalState.open && (
        <BomCreatorModal
          items={items}
          categories={categories}
          wishlist={wishlist}
          editingProject={bomModalState.editingProject}
          onSave={handleSaveProject}
          onClose={() => setBomModalState({ open: false })}
        />
      )}

      {/* Wishlist Item Modal */}
      {wishlistModalState.open && (
        <WishlistModal
          categories={categories}
          projects={projects}
          editingItem={wishlistModalState.editingItem}
          onSave={handleSaveWishlistItem}
          onClose={() => setWishlistModalState({ open: false })}
        />
      )}

      {/* Global Add Category Modal */}
      {isAddCategoryModalOpen && (
        <AddCategoryModal
          categories={categories}
          onSave={(newCat) => {
            handleAddCategory(newCat);
            setIsAddCategoryModalOpen(false);
          }}
          onClose={() => setIsAddCategoryModalOpen(false)}
        />
      )}
    </AndroidFrame>
  );
}

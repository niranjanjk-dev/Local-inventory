import React, { useState, useMemo } from 'react';
import {
  VaultItem,
  Category,
  Project,
  ProjectBomItem,
  WishlistItem,
} from '../types';
import { haptic } from '../utils/haptics';
import { exportProjectBomPdf } from '../services/bomPdf';
import {
  ClipboardList,
  Heart,
  Plus,
  ShoppingCart,
  Package,
  Edit3,
  Trash2,
  Check,
  CheckCircle2,
  AlertTriangle,
  Copy,
  FileDown,
  ChevronDown,
  ChevronUp,
  PackagePlus,
  Search,
  ArrowUpRight,
  Settings,
} from 'lucide-react';

interface ProjectsScreenProps {
  items: VaultItem[];
  categories: Category[];
  projects: Project[];
  wishlist: WishlistItem[];
  activeLoansCount: number;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onUpdateProject: (project: Project) => void;
  onOpenNewWishlist: () => void;
  onEditWishlist: (item: WishlistItem) => void;
  onDeleteWishlist: (item: WishlistItem) => void;
  onToggleWishlistPurchased: (item: WishlistItem) => void;
  onAddPurchasedToVault: (prefill: {
    name: string;
    quantity: number;
    price?: number;
    notes?: string;
    categoryId?: string;
  }) => void;
  onSaveToWishlistFromBom: (bomItem: ProjectBomItem, project: Project) => void;
  onOpenLoans: () => void;
  onOpenSettings: () => void;
  onCopySuccess: (msg: string) => void;
}

export const ProjectsScreen: React.FC<ProjectsScreenProps> = ({
  items,
  categories,
  projects,
  wishlist,
  activeLoansCount,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  onUpdateProject,
  onOpenNewWishlist,
  onEditWishlist,
  onDeleteWishlist,
  onToggleWishlistPurchased,
  onAddPurchasedToVault,
  onSaveToWishlistFromBom,
  onOpenLoans,
  onOpenSettings,
  onCopySuccess,
}) => {
  const [sectionTab, setSectionTab] = useState<'projects' | 'wishlist'>('projects');
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(
    projects[0]?.id || null
  );
  const [wishlistFilter, setWishlistFilter] = useState<'needed' | 'high' | 'purchased'>('needed');
  const [searchQuery, setSearchQuery] = useState('');

  const unpurchasedWishlistCount = wishlist.filter((w) => !w.isPurchased).length;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...projects]
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.bomItems.some((b) => b.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [projects, searchQuery]);

  const filteredWishlist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return [...wishlist]
      .filter((w) => {
        if (wishlistFilter === 'needed' && w.isPurchased) return false;
        if (wishlistFilter === 'high' && (w.isPurchased || w.priority !== 'high'))
          return false;
        if (wishlistFilter === 'purchased' && !w.isPurchased) return false;
        if (!q) return true;
        return (
          w.name.toLowerCase().includes(q) ||
          w.reason.toLowerCase().includes(q) ||
          w.details?.toLowerCase().includes(q) ||
          w.storeOrLink?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isPurchased !== b.isPurchased) return a.isPurchased ? 1 : -1;
        return priorityRank[a.priority] - priorityRank[b.priority];
      });
  }, [wishlist, wishlistFilter, searchQuery]);

  const totalWishlistCost = wishlist
    .filter((w) => !w.isPurchased)
    .reduce((sum, w) => sum + (w.estimatedPrice ? w.estimatedPrice * w.quantity : 0), 0);

  const handleToggleBomAcquired = (project: Project, bomItemId: string) => {
    haptic.selection();
    const updated: Project = {
      ...project,
      bomItems: project.bomItems.map((b) =>
        b.id === bomItemId ? { ...b, isAcquired: !b.isAcquired } : b
      ),
      updatedAt: Date.now(),
    };
    onUpdateProject(updated);
  };

  const handleCopyBom = async (project: Project) => {
    haptic.medium();
    const needed = project.bomItems.filter((b) => b.source === 'inventory');
    const toBuy = project.bomItems.filter((b) => b.source === 'to_buy');

    const lines = [
      `# ${project.name} (${project.status.replace('_', ' ').toUpperCase()})`,
      project.description ? project.description : '',
      '',
      `## Needed Components (${needed.length})`,
      ...needed.map((b) => `- [x] ${b.requiredQty}x ${b.name}`),
      '',
      `## Components To Buy (${toBuy.length})`,
      ...toBuy.map(
        (b) =>
          `- [${b.isAcquired ? 'x' : ' '}] ${b.requiredQty}x ${b.name}${
            b.estimatedPrice ? ` ($${b.estimatedPrice.toFixed(2)} ea)` : ''
          }${b.storeOrLink ? ` - ${b.storeOrLink}` : ''}`
      ),
    ].filter((l) => l !== undefined);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onCopySuccess(`Copied BOM for "${project.name}"!`);
    } catch {
      onCopySuccess('Unable to access clipboard on this device');
    }
  };

  const handleExportPdf = async (project: Project) => {
    haptic.medium();
    try {
      await exportProjectBomPdf(project, items);
      onCopySuccess(`Exported PDF BOM for "${project.name}"!`);
    } catch (err) {
      console.error('Failed to export BOM PDF:', err);
      onCopySuccess('Failed to generate BOM PDF');
    }
  };

  const statusBadge = (status: Project['status']) => {
    switch (status) {
      case 'completed':
        return { label: 'Completed', cls: 'bg-emerald-600 text-white' };
      case 'in_progress':
        return { label: 'In Progress', cls: 'bg-black text-white' };
      case 'on_hold':
        return { label: 'On Hold', cls: 'bg-zinc-200 text-zinc-700' };
      default:
        return { label: 'Planning', cls: 'bg-zinc-100 text-zinc-700 border border-zinc-200' };
    }
  };

  return (
    <div className="px-5 pt-3 pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-zinc-900 tracking-tight">
            Projects
          </h1>
          <p className="text-xs text-zinc-500 font-medium">
            BOM Creator, needed parts &amp; future wishlist
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic.light();
              onOpenLoans();
            }}
            className="px-3 py-1.5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold flex items-center gap-1"
            title="Borrow & Lend"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Loans{activeLoansCount > 0 ? ` (${activeLoansCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              haptic.light();
              onOpenSettings();
            }}
            className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-navigation: Projects & BOMs | Wishlist */}
      <div className="grid grid-cols-2 gap-2 bg-zinc-100 p-1 rounded-2xl border border-zinc-200">
        <button
          type="button"
          onClick={() => {
            haptic.selection();
            setSectionTab('projects');
            setSearchQuery('');
          }}
          className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            sectionTab === 'projects'
              ? 'bg-black text-white shadow-xs'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Projects &amp; BOM ({projects.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptic.selection();
            setSectionTab('wishlist');
            setSearchQuery('');
          }}
          className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            sectionTab === 'wishlist'
              ? 'bg-black text-white shadow-xs'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>Wishlist ({unpurchasedWishlistCount})</span>
        </button>
      </div>

      {/* Search + Primary Create Action */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              sectionTab === 'projects'
                ? 'Search projects or BOM parts...'
                : 'Search wishlist, details, reason...'
            }
            className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold pl-9 pr-3 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            haptic.medium();
            if (sectionTab === 'projects') {
              onOpenNewProject();
            } else {
              onOpenNewWishlist();
            }
          }}
          className="px-3.5 py-2.5 rounded-2xl bg-black hover:bg-zinc-800 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>{sectionTab === 'projects' ? 'New BOM' : 'Add Wish'}</span>
        </button>
      </div>

      {/* SECTION 1: PROJECTS & BOM CREATOR */}
      {sectionTab === 'projects' ? (
        filteredProjects.length === 0 ? (
          <div className="text-center py-12 bg-zinc-50 rounded-3xl border border-zinc-200 p-6 space-y-3">
            <ClipboardList className="w-10 h-10 text-zinc-400 mx-auto" />
            <div>
              <h3 className="text-sm font-bold text-zinc-800">
                No project BOMs yet
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                Create a Bill of Materials (BOM) by naming your project, picking needed Vault components, and listing parts to buy.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                haptic.medium();
                onOpenNewProject();
              }}
              className="px-4 py-2.5 rounded-2xl bg-black text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Create Project BOM
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProjects.map((project) => {
              const isExpanded = expandedProjectId === project.id;
              const needed = project.bomItems.filter((b) => b.source === 'inventory');
              const toBuy = project.bomItems.filter((b) => b.source === 'to_buy');
              const buyRemaining = toBuy.filter((b) => !b.isAcquired);
              const estCost = buyRemaining.reduce(
                (sum, b) =>
                  sum + (b.estimatedPrice ? b.estimatedPrice * b.requiredQty : 0),
                0
              );

              const shortagesCount = needed.filter((b) => {
                if (!b.itemId) return false;
                const stock = items.find((i) => i.id === b.itemId)?.quantity ?? 0;
                return stock < b.requiredQty;
              }).length;

              const badge = statusBadge(project.status);

              return (
                <div
                  key={project.id}
                  className={`bg-white rounded-3xl border transition-all overflow-hidden ${
                    isExpanded
                      ? 'border-zinc-900 shadow-sm'
                      : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  {/* Summary Header */}
                  <div
                    onClick={() => {
                      haptic.selection();
                      setExpandedProjectId(isExpanded ? null : project.id);
                    }}
                    className="p-4 cursor-pointer flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {shortagesCount > 0 && (
                          <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {shortagesCount} short in stock
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-extrabold text-zinc-900 truncate">
                        {project.name}
                      </h3>

                      {project.description && (
                        <p className="text-xs text-zinc-500 line-clamp-1">
                          {project.description}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] font-bold text-zinc-600 pt-0.5 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Package className="w-3.5 h-3.5 text-zinc-400" />
                          {needed.length} needed
                        </span>
                        <span className="flex items-center gap-1">
                          <ShoppingCart className="w-3.5 h-3.5 text-zinc-400" />
                          {buyRemaining.length}/{toBuy.length} to buy
                          {estCost > 0 ? ` ($${estCost.toFixed(0)})` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptic.light();
                          onEditProject(project);
                        }}
                        className="p-1.5 rounded-xl text-zinc-500 hover:text-black hover:bg-zinc-100"
                        title="Edit BOM"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          haptic.warning();
                          onDeleteProject(project);
                        }}
                        className="p-1.5 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-zinc-100"
                        title="Delete Project"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="p-1 text-zinc-400">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded BOM Details */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-zinc-100 bg-zinc-50/70 space-y-4">
                      {/* Quick Actions Row */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onEditProject(project)}
                          className="px-3 py-1.5 rounded-xl bg-black text-white text-xs font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Edit / Add Parts
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleExportPdf(project)}
                            className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1"
                          >
                            <FileDown className="w-3.5 h-3.5" /> Export PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyBom(project)}
                            className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-xs font-bold flex items-center gap-1"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </button>
                        </div>
                      </div>

                      {/* Needed Components List */}
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                          Components Needed ({needed.length})
                        </h4>
                        {needed.length === 0 ? (
                          <p className="text-xs text-zinc-400 italic">
                            No Vault components added yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {needed.map((b) => {
                              const vaultItem = b.itemId
                                ? items.find((i) => i.id === b.itemId)
                                : undefined;
                              const stock = vaultItem?.quantity ?? 0;
                              const isReady = !vaultItem || stock >= b.requiredQty;

                              return (
                                <div
                                  key={b.id}
                                  className="bg-white border border-zinc-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-zinc-900 truncate">
                                      <span className="font-black mr-1.5">
                                        {b.requiredQty}x
                                      </span>
                                      {b.name}
                                    </p>
                                    {vaultItem?.locationPath && (
                                      <p className="text-[10px] text-zinc-400 truncate">
                                        {vaultItem.locationPath}
                                      </p>
                                    )}
                                  </div>

                                  {vaultItem ? (
                                    <span
                                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                        isReady
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                                      }`}
                                    >
                                      {isReady
                                        ? `Have ${stock} ✓`
                                        : `Have ${stock} / Need ${b.requiredQty}`}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-zinc-400 shrink-0">
                                      Custom
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Components To Buy List */}
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                          Components To Buy ({toBuy.length})
                        </h4>
                        {toBuy.length === 0 ? (
                          <p className="text-xs text-zinc-400 italic">
                            Nothing to buy for this project.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {toBuy.map((b) => (
                              <div
                                key={b.id}
                                className={`bg-white border rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${
                                  b.isAcquired
                                    ? 'border-zinc-200 opacity-65'
                                    : 'border-zinc-200'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleBomAcquired(project, b.id)
                                    }
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                      b.isAcquired
                                        ? 'bg-black border-black text-white'
                                        : 'bg-white border-zinc-300'
                                    }`}
                                    title="Mark as bought"
                                  >
                                    {b.isAcquired && (
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    )}
                                  </button>

                                  <div className="min-w-0">
                                    <p
                                      className={`text-xs font-bold truncate ${
                                        b.isAcquired
                                          ? 'line-through text-zinc-400'
                                          : 'text-zinc-900'
                                      }`}
                                    >
                                      {b.requiredQty}x {b.name}
                                    </p>
                                    <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 font-semibold flex-wrap">
                                      {b.estimatedPrice !== undefined && (
                                        <span>
                                          ${(b.estimatedPrice * b.requiredQty).toFixed(2)}
                                        </span>
                                      )}
                                      {b.storeOrLink && <span>• {b.storeOrLink}</span>}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {!b.wishlistItemId && !b.isAcquired && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSaveToWishlistFromBom(b, project)
                                      }
                                      className="p-1.5 rounded-lg text-zinc-500 hover:text-black hover:bg-zinc-100"
                                      title="Save to Wishlist"
                                    >
                                      <Heart className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAddPurchasedToVault({
                                        name: b.name,
                                        quantity: b.requiredQty,
                                        price: b.estimatedPrice,
                                        notes: `Bought for project: ${project.name}${
                                          b.notes ? `\n${b.notes}` : ''
                                        }`,
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[10px] font-bold flex items-center gap-1"
                                    title="Add component to Vault"
                                  >
                                    <PackagePlus className="w-3 h-3" />
                                    <span>To Vault</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* SECTION 2: WISHLIST */
        <div className="space-y-3">
          {/* Wishlist Filter Pills & Est Cost */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {[
                { id: 'needed', label: `To Buy (${unpurchasedWishlistCount})` },
                {
                  id: 'high',
                  label: `High (${
                    wishlist.filter((w) => !w.isPurchased && w.priority === 'high')
                      .length
                  })`,
                },
                {
                  id: 'purchased',
                  label: `Bought (${wishlist.filter((w) => w.isPurchased).length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    haptic.selection();
                    setWishlistFilter(tab.id as typeof wishlistFilter);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    wishlistFilter === tab.id
                      ? 'bg-black text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {totalWishlistCost > 0 && (
              <span className="text-xs font-black text-zinc-900 bg-zinc-100 px-2.5 py-1 rounded-full border border-zinc-200">
                Est. ${totalWishlistCost.toFixed(2)}
              </span>
            )}
          </div>

          {filteredWishlist.length === 0 ? (
            <div className="text-center py-12 bg-zinc-50 rounded-3xl border border-zinc-200 p-6 space-y-3">
              <Heart className="w-10 h-10 text-zinc-400 mx-auto" />
              <div>
                <h3 className="text-sm font-bold text-zinc-800">
                  {wishlistFilter === 'purchased'
                    ? 'No purchased wishlist items yet'
                    : 'Your component wishlist is empty'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Save components you want to buy in the future along with their specs and the reason you need them.
                </p>
              </div>
              {wishlistFilter !== 'purchased' && (
                <button
                  type="button"
                  onClick={() => {
                    haptic.medium();
                    onOpenNewWishlist();
                  }}
                  className="px-4 py-2.5 rounded-2xl bg-black text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Component to Wishlist
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredWishlist.map((w) => {
                const linkedProj = w.projectId
                  ? projects.find((p) => p.id === w.projectId)
                  : undefined;
                const linkedCat = w.categoryId
                  ? categories.find((c) => c.id === w.categoryId)
                  : undefined;

                return (
                  <div
                    key={w.id}
                    className={`bg-white rounded-3xl border p-4 space-y-2.5 ${
                      w.isPurchased ? 'border-zinc-200 opacity-70' : 'border-zinc-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            w.priority === 'high'
                              ? 'bg-black text-white'
                              : w.priority === 'medium'
                                ? 'bg-zinc-200 text-zinc-800'
                                : 'bg-zinc-100 text-zinc-500'
                          }`}
                        >
                          {w.priority}
                        </span>
                        <span className="text-xs font-black text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-lg">
                          x{w.quantity}
                        </span>
                        {w.estimatedPrice !== undefined && (
                          <span className="text-xs font-bold text-zinc-700">
                            ${(w.estimatedPrice * w.quantity).toFixed(2)}
                          </span>
                        )}
                        {linkedProj && (
                          <span className="text-[10px] font-bold bg-zinc-50 border border-zinc-200 text-zinc-600 px-2 py-0.5 rounded-full">
                            Project: {linkedProj.name}
                          </span>
                        )}
                        {linkedCat && (
                          <span className="text-[10px] font-bold text-zinc-500">
                            • {linkedCat.name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            haptic.light();
                            onEditWishlist(w);
                          }}
                          className="p-1.5 rounded-xl text-zinc-500 hover:text-black hover:bg-zinc-100"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            haptic.warning();
                            onDeleteWishlist(w);
                          }}
                          className="p-1.5 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-zinc-100"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <h3
                      className={`text-base font-extrabold text-zinc-900 ${
                        w.isPurchased ? 'line-through text-zinc-400' : ''
                      }`}
                    >
                      {w.name}
                    </h3>

                    {/* Reason */}
                    <div className="bg-zinc-50 border border-zinc-200 rounded-2xl px-3 py-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 block">
                        Reason
                      </span>
                      <p className="text-xs font-semibold text-zinc-800 mt-0.5">
                        {w.reason}
                      </p>
                    </div>

                    {/* Details */}
                    {w.details && (
                      <p className="text-xs text-zinc-600 leading-relaxed">
                        <strong className="text-zinc-800">Details:</strong> {w.details}
                      </p>
                    )}

                    {w.storeOrLink && (
                      <p className="text-[11px] font-semibold text-zinc-500 truncate">
                        Source: {w.storeOrLink}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          haptic.selection();
                          onToggleWishlistPurchased(w);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{w.isPurchased ? 'Move to To-Buy' : 'Mark Bought'}</span>
                      </button>

                      {!w.isPurchased && (
                        <button
                          type="button"
                          onClick={() => {
                            haptic.success();
                            onToggleWishlistPurchased(w);
                            onAddPurchasedToVault({
                              name: w.name,
                              quantity: w.quantity,
                              price: w.estimatedPrice,
                              categoryId: w.categoryId,
                              notes: [w.details, `Reason: ${w.reason}`]
                                .filter(Boolean)
                                .join('\n'),
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-black hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          <span>Bought → Add to Vault</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

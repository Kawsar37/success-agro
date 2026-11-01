"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Modal } from "@/components/ui/Modal";
import { formatBDT } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
  Package,
  Plus,
  Edit3,
  Trash2,
  X,
  Search,
  AlertTriangle,
  Tag,
} from "lucide-react";

export default function ProductsPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<any | null>(null);

  // Form state for adding new item
  const [newProduct, setNewProduct] = useState<{
    name: string;
    banglaName: string;
    packSize: string;
    cartonSize: string | number;
    tradePrice: string;
    mrp: string;
    productCode: string;
    minimumStockAlert: string;
  }>({
    name: "",
    banglaName: "",
    packSize: "500 ml",
    cartonSize: "20",
    tradePrice: "",
    mrp: "",
    productCode: "",
    minimumStockAlert: "50",
  });

  // Form state for editing complete product info
  const [editProductForm, setEditProductForm] = useState({
    name: "",
    banglaName: "",
    productCode: "",
    packSize: "",
    cartonSize: "1",
    tradePrice: "",
    mrp: "",
    minimumStockAlert: "50",
    isActive: true,
  });

  const { data: products, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: async () => (await api.get("/master-data/products")).data.data,
  });

  // Create Product Mutation
  const createProductMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/master-data/products", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("New agro product added successfully!");
      setIsAddModalOpen(false);
      setNewProduct({
        name: "",
        banglaName: "",
        packSize: "500 ml",
        cartonSize: "20",
        tradePrice: "",
        mrp: "",
        productCode: "",
        minimumStockAlert: "50",
      });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to add agro product");
    },
  });

  // Update Product Mutation
  const updateProductMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const res = await api.put(`/master-data/products/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Product details and pricing updated successfully!");
      setEditingProduct(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to update product");
    },
  });

  // Delete Product Mutation
  const deleteProductMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/master-data/products/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Product deleted successfully!");
      setDeletingProduct(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to delete product");
    },
  });

  const handleOpenEdit = (prod: any) => {
    setEditingProduct(prod);
    setEditProductForm({
      name: prod.name || "",
      banglaName: prod.banglaName || "",
      productCode: prod.productCode || "",
      packSize: prod.packSize || "",
      cartonSize: String(prod.cartonSize ?? "1"),
      tradePrice: String(prod.tradePrice ?? ""),
      mrp: String(prod.mrp ?? ""),
      minimumStockAlert: String(prod.minimumStockAlert ?? "50"),
      isActive: prod.isActive !== undefined ? prod.isActive : true,
    });
  };

  const handleUpdateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editProductForm.name.trim()) {
      toast.error("Product name is required");
      return;
    }
    if (!editProductForm.tradePrice || !editProductForm.mrp) {
      toast.error("Both Dealer Price and Retail MRP are required");
      return;
    }

    updateProductMutation.mutate({
      id: editingProduct._id,
      payload: {
        name: editProductForm.name.trim(),
        banglaName: editProductForm.banglaName.trim() || undefined,
        productCode: editProductForm.productCode.trim() || undefined,
        packSize: editProductForm.packSize.trim() || "1 unit",
        cartonSize: Number(editProductForm.cartonSize) || 1,
        tradePrice: Number(editProductForm.tradePrice),
        mrp: Number(editProductForm.mrp),
        minimumStockAlert: Number(editProductForm.minimumStockAlert) || 50,
        isActive: editProductForm.isActive,
      },
    });
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProduct.name.trim()) {
      toast.error("Product name is required");
      return;
    }
    if (!newProduct.tradePrice || !newProduct.mrp) {
      toast.error("Dealer price and Retail MRP are required");
      return;
    }

    createProductMutation.mutate({
      name: newProduct.name.trim(),
      banglaName: newProduct.banglaName.trim() || undefined,
      packSize: newProduct.packSize.trim() || "1 unit",
      cartonSize: Number(newProduct.cartonSize) || 1,
      tradePrice: Number(newProduct.tradePrice),
      mrp: Number(newProduct.mrp),
      productCode: newProduct.productCode.trim() || undefined,
      minimumStockAlert: Number(newProduct.minimumStockAlert) || 50,
    });
  };

  const filtered = products?.filter((p: any) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.banglaName && p.banglaName.includes(searchTerm)) ||
    p.productCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Agro Products & Pricing</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Manufactured agrochemicals, pack sizes & official dealer trade pricing
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name or code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full py-2 pl-9 pr-3 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {isAdmin && (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            )}
          </div>
        </div>

        {/* Product Cards */}
        {isLoading ? (
          <div className="flex justify-center p-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filtered?.map((prod: any) => (
              <div
                key={prod._id}
                className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {prod.productCode}
                      </span>
                      {!prod.isActive && (
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
                          Inactive
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium text-slate-500">{prod.category?.name || "Agro"}</span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-base mt-2">{prod.name}</h3>
                  {prod.banglaName && (
                    <p className="text-xs text-slate-500 font-medium mt-0.5">{prod.banglaName}</p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="bg-slate-100 text-slate-700 text-xs px-2 py-1 rounded font-medium">
                      Pack: {prod.packSize}
                    </span>
                    <span className="bg-slate-100 text-slate-700 text-xs px-2 py-1 rounded font-medium">
                      Carton: {prod.cartonSize || 1} units
                    </span>
                    {prod.minimumStockAlert > 0 && (
                      <span className="bg-slate-50 text-slate-500 text-xs px-2 py-1 rounded border border-slate-200/60 font-medium">
                        Alert: &lt;{prod.minimumStockAlert}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-3 border-t border-slate-100">
                  <div className="flex justify-between items-baseline mb-3">
                    <div>
                      <span className="text-[11px] text-slate-400 block uppercase font-semibold">Dealer Price</span>
                      <span className="text-lg font-bold text-emerald-700">{formatBDT(prod.tradePrice)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-slate-400 block uppercase font-semibold">MRP Retail</span>
                      <span className="text-sm font-semibold text-slate-600">{formatBDT(prod.mrp)}</span>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        onClick={() => handleOpenEdit(prod)}
                        className="flex-1 py-1.5 px-3 border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Product</span>
                      </button>
                      <button
                        onClick={() => setDeletingProduct(prod)}
                        title="Delete Product"
                        className="p-1.5 border border-slate-200 hover:border-rose-400 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* MODAL: ADD PRODUCT ITEM (ADMIN ONLY) */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
            <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-[calc(100vw-1.5rem)] sm:max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-bold text-slate-900 text-sm">Add New Product Item</h3>
                </div>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateProduct} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newProduct.name}
                    onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                    placeholder="e.g. Bio-Gro 500ml or Agro-Shield"
                    className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Bangla Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={newProduct.banglaName}
                    onChange={(e) => setNewProduct({ ...newProduct, banglaName: e.target.value })}
                    placeholder="e.g. বায়ো-গ্রো"
                    className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Pack Size *
                    </label>
                    <input
                      type="text"
                      required
                      value={newProduct.packSize}
                      onChange={(e) => setNewProduct({ ...newProduct, packSize: e.target.value })}
                      placeholder="e.g. 500 ml, 1 L, 100 gm"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Carton Size (Units)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={newProduct.cartonSize}
                      onChange={(e) => setNewProduct({ ...newProduct, cartonSize: e.target.value })}
                      placeholder="e.g. 20"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Dealer Price (৳) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={newProduct.tradePrice}
                      onChange={(e) => setNewProduct({ ...newProduct, tradePrice: e.target.value })}
                      placeholder="e.g. 320"
                      className="w-full py-2 px-3 border border-emerald-300 bg-emerald-50/50 rounded-lg text-xs font-bold text-emerald-800"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Price sold to dealers</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Retail MRP (৳) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={newProduct.mrp}
                      onChange={(e) => setNewProduct({ ...newProduct, mrp: e.target.value })}
                      placeholder="e.g. 380"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Printed retail price</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Custom Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={newProduct.productCode}
                      onChange={(e) => setNewProduct({ ...newProduct, productCode: e.target.value })}
                      placeholder="Auto PRD-xxx"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Min Stock Alert
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newProduct.minimumStockAlert}
                      onChange={(e) => setNewProduct({ ...newProduct, minimumStockAlert: e.target.value })}
                      placeholder="e.g. 50"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createProductMutation.isPending}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50"
                  >
                    {createProductMutation.isPending ? "Adding..." : "Add Product"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: EDIT PRODUCT INFO & DETAILS (ADMIN ONLY) */}
        {editingProduct && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
            <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Edit Product Information</h3>
                  <span className="text-xs text-slate-500 font-medium">Code: {editingProduct.productCode}</span>
                </div>
                <button
                  onClick={() => setEditingProduct(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleUpdateProduct} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Product Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editProductForm.name}
                    onChange={(e) => setEditProductForm({ ...editProductForm, name: e.target.value })}
                    placeholder="e.g. Bio-Gro 500ml"
                    className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Bangla Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={editProductForm.banglaName}
                      onChange={(e) => setEditProductForm({ ...editProductForm, banglaName: e.target.value })}
                      placeholder="e.g. বায়ো-গ্রো"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Product Code
                    </label>
                    <input
                      type="text"
                      value={editProductForm.productCode}
                      onChange={(e) => setEditProductForm({ ...editProductForm, productCode: e.target.value })}
                      placeholder="PRD-XXXX"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs uppercase font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Dealer Price (৳) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={editProductForm.tradePrice}
                      onChange={(e) => setEditProductForm({ ...editProductForm, tradePrice: e.target.value })}
                      className="w-full py-2 px-3 border border-emerald-300 bg-emerald-50/50 rounded-lg text-sm font-bold text-emerald-800 focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Price charged to dealers</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Retail MRP (৳) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={editProductForm.mrp}
                      onChange={(e) => setEditProductForm({ ...editProductForm, mrp: e.target.value })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Maximum retail price</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Pack Size *
                    </label>
                    <input
                      type="text"
                      required
                      value={editProductForm.packSize}
                      onChange={(e) => setEditProductForm({ ...editProductForm, packSize: e.target.value })}
                      placeholder="e.g. 500 ml"
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Carton Size (Units)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editProductForm.cartonSize}
                      onChange={(e) => setEditProductForm({ ...editProductForm, cartonSize: e.target.value })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Min Stock Alert
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editProductForm.minimumStockAlert}
                      onChange={(e) => setEditProductForm({ ...editProductForm, minimumStockAlert: e.target.value })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Distribution Status
                    </label>
                    <select
                      value={editProductForm.isActive ? "active" : "inactive"}
                      onChange={(e) => setEditProductForm({ ...editProductForm, isActive: e.target.value === "active" })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs bg-white"
                    >
                      <option value="active">Active (Available for Orders)</option>
                      <option value="inactive">Inactive (Suspended)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateProductMutation.isPending}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50"
                  >
                    {updateProductMutation.isPending ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: CONFIRM PRODUCT DELETION */}
        {deletingProduct && (
          <Modal
            isOpen={!!deletingProduct}
            onClose={() => setDeletingProduct(null)}
            title="Confirm Product Deletion"
            maxWidth="md"
          >
            <div className="space-y-4">
              <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 p-3.5 rounded-lg text-rose-800 text-xs">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-900">Irreversible Action</p>
                  <p className="mt-0.5 text-rose-700">
                    Are you sure you want to delete{" "}
                    <strong>{deletingProduct.name}</strong> (Code:{" "}
                    <span className="font-mono">{deletingProduct.productCode}</span>)?
                    This item will be permanently removed.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/60 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Dealer Trade Price:</span>
                  <strong className="text-slate-800">{formatBDT(deletingProduct.tradePrice)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Retail MRP:</span>
                  <strong className="text-slate-800">{formatBDT(deletingProduct.mrp)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pack Size:</span>
                  <strong className="text-slate-800">{deletingProduct.packSize || "1 unit"}</strong>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeletingProduct(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteProductMutation.isPending}
                  onClick={() => deletingProduct && deleteProductMutation.mutate(deletingProduct._id)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  {deleteProductMutation.isPending && <LoadingSpinner size="sm" />}
                  Delete Product
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </AppShell>
  );
}

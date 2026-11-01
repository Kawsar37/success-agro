import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { Product } from "../src/models/Product.js";
import { Dealer } from "../src/models/Dealer.js";
import { SalesOrder } from "../src/models/SalesOrder.js";
import { Territory } from "../src/models/Territory.js";
import { SalesOfficer } from "../src/models/SalesOfficer.js";

let mongod: MongoMemoryServer;
let adminToken = "";
let staffToken = "";

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  // Create Admin
  const admin = await User.create({
    name: "Admin",
    phone: "01743295827",
    email: "admin@successagro.com",
    password: "password123",
    role: "Admin",
    isActive: true,
  });

  // Create SalesOfficer
  const staff = await User.create({
    name: "Staff",
    phone: "01700000001",
    email: "staff@successagro.com",
    password: "password123",
    role: "SalesOfficer",
    isActive: true,
  });

  // Login Admin
  const adminRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ identifier: "01743295827", password: "password123" });
  expect(adminRes.status).toBe(200);
  adminToken = adminRes.body.data.token;

  // Login Staff
  const staffRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ identifier: "01700000001", password: "password123" });
  expect(staffRes.status).toBe(200);
  staffToken = staffRes.body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe("Agro Product Management - Edit Name & Delete Feature", () => {
  let createdProductId = "";
  let productCode = "";

  it("allows Admin to create a new agro product", async () => {
    const res = await request(app)
      .post("/api/v1/master-data/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Bio-Fertilizer Max",
        banglaName: "বায়ো ফার্টিলাইজার ম্যাক্স",
        packSize: "1 Liter",
        cartonSize: 12,
        tradePrice: 550,
        mrp: 650,
        productCode: "BIO-MAX-01",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe("Bio-Fertilizer Max");
    expect(res.body.data.banglaName).toBe("বায়ো ফার্টিলাইজার ম্যাক্স");
    expect(res.body.data.tradePrice).toBe(550);
    expect(res.body.data.mrp).toBe(650);

    createdProductId = res.body.data._id;
    productCode = res.body.data.productCode;
  });

  it("allows Admin to edit the product name and all product info", async () => {
    const res = await request(app)
      .put(`/api/v1/master-data/products/${createdProductId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Bio-Fertilizer Ultra Premium",
        banglaName: "বায়ো ফার্টিলাইজার আল্ট্রা প্রিমিয়াম",
        packSize: "2 Liter",
        cartonSize: 6,
        tradePrice: 1050,
        mrp: 1250,
        isActive: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe("Bio-Fertilizer Ultra Premium");
    expect(res.body.data.banglaName).toBe("বায়ো ফার্টিলাইজার আল্ট্রা প্রিমিয়াম");
    expect(res.body.data.packSize).toBe("2 Liter");
    expect(res.body.data.cartonSize).toBe(6);
    expect(res.body.data.tradePrice).toBe(1050);
    expect(res.body.data.mrp).toBe(1250);
  });

  it("rejects updating product name with empty string", async () => {
    const res = await request(app)
      .put(`/api/v1/master-data/products/${createdProductId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "   ",
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("cannot be empty");
  });

  it("blocks non-admin users from updating product info", async () => {
    const res = await request(app)
      .put(`/api/v1/master-data/products/${createdProductId}`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({
        name: "Hacked Product Name",
      });

    expect(res.status).toBe(403);
  });

  it("blocks non-admin users from deleting products", async () => {
    const res = await request(app)
      .delete(`/api/v1/master-data/products/${createdProductId}`)
      .set("Authorization", `Bearer ${staffToken}`);

    expect(res.status).toBe(403);
  });

  it("allows Admin to delete an unused product", async () => {
    const res = await request(app)
      .delete(`/api/v1/master-data/products/${createdProductId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain("Product deleted successfully");

    // Verify it is gone from database
    const verify = await Product.findById(createdProductId);
    expect(verify).toBeNull();
  });

  it("returns 404 when attempting to delete a non-existent product", async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const res = await request(app)
      .delete(`/api/v1/master-data/products/${fakeId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
  });

  it("prevents deleting a product if it is referenced in an existing sales order", async () => {
    // 1. Create a product
    const product = await Product.create({
      productCode: "TEST-PROD-99",
      name: "Protected Agro Chemical",
      packSize: "500 ml",
      tradePrice: 300,
      mrp: 350,
      category: new mongoose.Types.ObjectId(),
      unit: new mongoose.Types.ObjectId(),
    });

    // 2. Create territory and sales officer
    const territory = await Territory.create({ name: "Bogura Central", region: "North" });
    const officer = await SalesOfficer.create({
      officerCode: "SO-TEST-01",
      name: "Tariqul",
      phone: "01711112222",
      territory: territory._id,
      user: new mongoose.Types.ObjectId(),
    });

    // 3. Create a dealer
    const dealer = await Dealer.create({
      dealerCode: "DLR-9999",
      businessName: "Bogura Agro Traders",
      proprietorName: "Hasan",
      phone: "01722223333",
      address: "Bogura Sadar Bazar",
      territory: territory._id,
      assignedSalesOfficer: officer._id,
    });

    // 4. Create a sales order containing this product
    await SalesOrder.create({
      orderNumber: "ORD-TEST-0001",
      dealer: dealer._id,
      salesOfficer: officer._id,
      items: [
        {
          product: product._id,
          quantity: 10,
          unitPrice: 300,
          totalAmount: 3000,
        },
      ],
      subtotal: 3000,
      totalAmount: 3000,
      grandTotal: 3000,
      createdBy: new mongoose.Types.ObjectId(),
    });

    // 5. Attempt to delete product
    const res = await request(app)
      .delete(`/api/v1/master-data/products/${product._id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("associated transaction records");

    // Ensure product still exists
    const stillExists = await Product.findById(product._id);
    expect(stillExists).not.toBeNull();
  });
});
